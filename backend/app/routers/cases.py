"""Case intake, document registration and investigation."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.audit import append_audit, entry_to_dict
from app.config import settings
from app.db import get_db
from app.engine.analysis import analyze_case
from app.models import AuditRow, CaseRow
from app.schemas import (
    CaseCreate,
    CaseDetail,
    CaseSummary,
    DocumentIn,
    InvestigationResponse,
)
from app.security import READ_ROLES, redact_case, require_roles
from app.services import build_case_record, detail_of, iso, make_document, next_case_ref, summary_of, touch, utc_now

router = APIRouter(prefix="/cases", tags=["cases"])

READERS = require_roles(*READ_ROLES)
WRITERS = require_roles("intake_officer", "reviewing_officer", "supervisor")
INVESTIGATORS = require_roles("intake_officer", "reviewing_officer", "supervisor")
CLOSED = {"approved", "rejected", "escalated"}


def get_case_or_404(db: Session, case_id: str) -> CaseRow:
    row = db.get(CaseRow, case_id)
    if row is None:
        raise HTTPException(status_code=404, detail=f"Case {case_id} was not found.")
    return row


def _audit_count(db: Session, case_id: str) -> int:
    return db.execute(select(func.count()).select_from(AuditRow).where(AuditRow.case_id == case_id)).scalar_one()


@router.get("", response_model=list[CaseSummary], summary="List cases in the portfolio")
def list_cases(
    case_status: str | None = Query(default=None, alias="status"),
    case_type: str | None = Query(default=None, alias="type"),
    priority: str | None = None,
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: dict = Depends(READERS),
) -> list[CaseSummary]:
    stmt = select(CaseRow)
    if case_status:
        stmt = stmt.where(CaseRow.status == case_status)
    if case_type:
        stmt = stmt.where(CaseRow.type == case_type)
    if priority:
        stmt = stmt.where(CaseRow.priority == priority)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                CaseRow.title.ilike(like),
                CaseRow.ref.ilike(like),
                CaseRow.applicant_name.ilike(like),
            )
        )
    stmt = stmt.order_by(CaseRow.updated_at.desc()).offset(offset).limit(limit)
    rows = db.execute(stmt).scalars().all()
    return [CaseSummary(**summary_of(row)) for row in rows]


@router.post("", response_model=CaseDetail, status_code=status.HTTP_201_CREATED, summary="Register a case")
def create_case(
    payload: CaseCreate,
    db: Session = Depends(get_db),
    officer: dict = Depends(WRITERS),
) -> CaseDetail:
    ref = next_case_ref(db)
    record = build_case_record(payload, ref)
    row = CaseRow(
        id=record["id"],
        ref=ref,
        title=record["title"],
        type=record["type"],
        status=record["status"],
        priority=record["priority"],
        department=record["department"],
        applicant_name=record["applicant"]["name"],
        created_at=record["createdAt"],
        updated_at=record["lastActivityAt"],
        payload=record,
    )
    db.add(row)

    append_audit(
        db,
        ts=record["createdAt"],
        case_id=row.id,
        case_ref=ref,
        actor_type="human",
        actor_id=officer["id"],
        actor_name=f'{officer["name"]} · {officer["title"]}',
        category="case",
        action="Case registered",
        detail=(
            f'{ref} created from {record["channel"]}. Priority {record["priority"]}. '
            f'Policies in scope: {", ".join(record["policyCodes"])}.'
        ),
        meta={"caseType": record["type"], "priority": record["priority"], "role": officer["role"]},
    )
    db.commit()
    db.refresh(row)
    return CaseDetail(**detail_of(row, _audit_count(db, row.id)))


@router.get("/{case_id}", response_model=CaseDetail, summary="Read a case with its recommendation")
def read_case(
    case_id: str,
    redact: bool | None = Query(default=None, description="Override the default PII redaction setting."),
    db: Session = Depends(get_db),
    _: dict = Depends(READERS),
) -> CaseDetail:
    row = get_case_or_404(db, case_id)
    payload = row.payload
    recommendation = row.recommendation
    should_redact = settings.redaction_default if redact is None else redact
    if should_redact:
        payload = redact_case(payload)
        if recommendation:
            recommendation = {
                **recommendation,
                "evidence": [
                    {**item, "quote": None, "sourceName": item["sourceName"], "redacted": True}
                    if item.get("quote")
                    else item
                    for item in recommendation.get("evidence", [])
                ],
            }
    detail = detail_of(row, _audit_count(db, case_id))
    detail["case"] = payload
    detail["recommendation"] = recommendation
    return CaseDetail(**detail)


@router.post("/{case_id}/documents", response_model=CaseDetail, summary="Register a parsed document")
def add_document(
    case_id: str,
    payload: DocumentIn,
    db: Session = Depends(get_db),
    officer: dict = Depends(WRITERS),
) -> CaseDetail:
    row = get_case_or_404(db, case_id)
    if row.status in CLOSED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Documents cannot be added to a closed case. Reopen it first.",
        )
    document = make_document(payload, row.ref)
    record = dict(row.payload)
    record["documents"] = [*(record.get("documents") or []), document]
    row.payload = record
    touch(row)

    append_audit(
        db,
        case_id=row.id,
        case_ref=row.ref,
        actor_type="system",
        actor_id="SYS-INGEST",
        actor_name="Document ingestion service",
        category="case",
        action="Document registered",
        detail=(
            f'{document["name"]} · {document["sizeKb"]} KB · parse status {document["parseStatus"]} · '
            f'checksum {document["checksum"]}. Uploaded by {officer["name"]}.'
        ),
        meta={
            "documentId": document["id"],
            "kind": document["kind"],
            "checksum": document["checksum"],
            "checksumVerified": document["parseStatus"] == "parsed",
            "uploadedBy": officer["id"],
        },
    )
    db.commit()
    db.refresh(row)
    return CaseDetail(**detail_of(row, _audit_count(db, case_id)))


@router.post("/{case_id}/investigate", response_model=InvestigationResponse, summary="Run the deterministic investigation")
def investigate(
    case_id: str,
    db: Session = Depends(get_db),
    officer: dict = Depends(INVESTIGATORS),
) -> InvestigationResponse:
    row = get_case_or_404(db, case_id)
    if row.status in CLOSED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This case already has a signed decision. Start a new case to re-investigate.",
        )
    if not (row.payload.get("documents") or []) and not (row.payload.get("declaredFacts") or {}):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Attach at least one document or declared fact before investigating.",
        )

    analysis = analyze_case(row.payload)
    recommendation = analysis["recommendation"]
    recommendation["generatedAt"] = iso(utc_now())
    row.recommendation = recommendation
    touch(row, status="awaiting_review")

    refs = recommendation["policyRefs"]
    checks = recommendation["rules"]
    failed = [c for c in checks if c["status"] == "fail"]
    unknown = [c for c in checks if c["status"] == "unknown"]
    passed = [c for c in checks if c["status"] == "pass"]

    before = _audit_count(db, case_id)
    append_audit(
        db,
        case_id=row.id,
        case_ref=row.ref,
        actor_type="agent",
        actor_id="planner",
        actor_name="Planner Agent",
        category="agent",
        action="Case decomposed",
        detail=(
            f'5 workstreams created. Policy scope: {", ".join(row.payload.get("policyCodes") or [])}. '
            f'{len(row.payload.get("documents") or [])} documents registered for extraction. (simulation)'
        ),
        meta={"mode": "simulation", "tasks": 5, "runBy": officer["id"]},
    )
    append_audit(
        db,
        case_id=row.id,
        case_ref=row.ref,
        actor_type="agent",
        actor_id="policy",
        actor_name="Policy Researcher",
        category="retrieval",
        action="Policy sections retrieved",
        detail=(
            f'{len(refs)} sections retrieved with verbatim excerpts. Top: '
            + ("; ".join(f'{r["code"]} §{r["sectionId"]} ({round(r["relevance"] * 100)}%)' for r in refs[:3]) or "none")
            + ". (simulation)"
        ),
        meta={"tool": "rag.search", "mode": "simulation", "sections": len(refs)},
    )
    append_audit(
        db,
        case_id=row.id,
        case_ref=row.ref,
        actor_type="agent",
        actor_id="analyst",
        actor_name="Data Analyst",
        category="agent",
        action="Records cross-checked",
        detail=(
            f'{len(checks)} rule inputs mapped. {len(recommendation["contradictions"])} contradiction(s), '
            f'{len(recommendation["missing"])} evidence gap(s). '
            f'{recommendation["verification"]["documentQuotes"]} quotations traced to source documents. (simulation)'
        ),
        meta={
            "tool": "records.crosscheck",
            "contradictions": len(recommendation["contradictions"]),
            "missing": len(recommendation["missing"]),
        },
    )
    append_audit(
        db,
        case_id=row.id,
        case_ref=row.ref,
        actor_type="agent",
        actor_id="risk",
        actor_name="Risk Assessor",
        category="agent",
        action="Rules evaluated",
        detail=(
            f'{len(passed)} passed · {len(failed)} failed · {len(unknown)} unverified. Weighted risk '
            f'{recommendation["riskScore"]}/100 ({recommendation["riskLevel"]}). (simulation)'
        ),
        meta={"tool": "rules.evaluate", "riskScore": recommendation["riskScore"]},
    )
    append_audit(
        db,
        case_id=row.id,
        case_ref=row.ref,
        actor_type="agent",
        actor_id="verifier",
        actor_name="Verifier Agent",
        category="recommendation",
        action="Recommendation generated",
        detail=(
            f'{recommendation["headline"]}. Confidence {round(recommendation["confidence"] * 100)}%. '
            f'{recommendation["verification"]["citationsVerified"]}/{recommendation["verification"]["citationsChecked"]} '
            f'citations verified. Engine {recommendation["engine"]} (simulation).'
        ),
        meta={
            "decision": recommendation["decision"],
            "confidence": recommendation["confidence"],
            "riskScore": recommendation["riskScore"],
            "checksum": recommendation["verification"]["checksum"],
            "mode": "simulation",
        },
    )
    db.commit()
    db.refresh(row)

    return InvestigationResponse(
        case_id=row.id,
        ref=row.ref,
        status=row.status,
        mode="simulation",
        engine=recommendation["engine"],
        recommendation=recommendation,
        audit_entries=_audit_count(db, case_id) - before,
    )


@router.get("/{case_id}/recommendation", summary="Read the latest recommendation")
def read_recommendation(
    case_id: str,
    db: Session = Depends(get_db),
    _: dict = Depends(READERS),
) -> dict[str, Any]:
    row = get_case_or_404(db, case_id)
    if not row.recommendation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No recommendation exists yet. Run the investigation first.",
        )
    return row.recommendation


@router.get("/{case_id}/audit", summary="Read the audit trail for one case")
def read_case_audit(
    case_id: str,
    db: Session = Depends(get_db),
    _: dict = Depends(READERS),
) -> dict[str, Any]:
    get_case_or_404(db, case_id)
    rows = (
        db.execute(select(AuditRow).where(AuditRow.case_id == case_id).order_by(AuditRow.seq.asc()))
        .scalars()
        .all()
    )
    return {"caseId": case_id, "entries": [entry_to_dict(row) for row in rows]}
