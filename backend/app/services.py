"""Domain helpers shared by the routers."""

from __future__ import annotations

import hashlib
import re
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.corpus import case_type_meta, policies_by_code
from app.models import CaseRow
from app.schemas import CaseCreate

REF_RE = re.compile(r"(\d+)$")
DEFAULT_POLICIES = {
    "permit": ["AG-PER-004", "AG-DOC-003"],
    "benefits": ["AG-BEN-012", "AG-DOC-003"],
    "grievance": ["AG-GRV-002"],
    "compliance": ["AG-ENV-009", "AG-DOC-003"],
    "verification": ["AG-PROC-001", "AG-DOC-003"],
}


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso(moment: datetime) -> str:
    return moment.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def add_hours(moment: datetime, hours: float) -> datetime:
    return moment + timedelta(hours=hours)


def next_case_ref(db: Session) -> str:
    refs = db.execute(select(CaseRow.ref)).scalars().all()
    numbers = [int(match.group(1)) for ref in refs if (match := REF_RE.search(ref))]
    return f"AG-2026-{max(numbers, default=140) + 1:04d}"


def default_policies_for(case_type: str) -> list[str]:
    known = policies_by_code()
    return [code for code in DEFAULT_POLICIES.get(case_type, []) if code in known]


def build_case_record(payload: CaseCreate, ref: str) -> dict[str, Any]:
    now = utc_now()
    meta = case_type_meta().get(payload.type, {})
    policy_codes = [code for code in payload.policy_codes if code in policies_by_code()] or default_policies_for(payload.type)
    suffix = ref.rsplit("-", 1)[-1]
    return {
        "id": f"case-{suffix}",
        "ref": ref,
        "title": payload.title,
        "type": payload.type,
        "department": payload.department or meta.get("department", ""),
        "applicant": {
            "name": payload.applicant.name,
            "entityType": payload.applicant.entity_type,
            "contact": payload.applicant.contact,
            "location": payload.applicant.location,
        },
        "description": payload.description,
        "priority": payload.priority,
        "status": "queued",
        "origin": "user",
        "createdAt": iso(now),
        "submittedAt": iso(now),
        "dueAt": iso(add_hours(now, payload.sla_hours)),
        "slaHours": payload.sla_hours,
        "jurisdiction": payload.jurisdiction or meta.get("department", ""),
        "channel": payload.channel,
        "tags": [tag.model_dump(by_alias=True) for tag in payload.tags],
        "declaredFacts": payload.declared_facts,
        "documents": [],
        "policyCodes": policy_codes,
        "lastActivityAt": iso(now),
    }


def touch(row: CaseRow, *, status: str | None = None) -> None:
    now = iso(utc_now())
    payload = dict(row.payload or {})
    if status:
        row.status = status
        payload["status"] = status
    payload["lastActivityAt"] = now
    row.payload = payload
    row.updated_at = now


def make_document(payload: Any, case_ref: str) -> dict[str, Any]:
    text = payload.text or "\n".join(payload.pages_text)
    checksum = hashlib.sha256(text.encode("utf-8")).hexdigest()[:12]
    size_kb = payload.size_kb if payload.size_kb is not None else max(1, round(len(text.encode("utf-8")) / 1024))
    slug = re.sub(r"[^a-z0-9]+", "-", payload.name.lower()).strip("-")[:42] or "document"
    return {
        "id": f"doc-{case_ref.lower()}-{slug}",
        "name": payload.name,
        "kind": payload.kind,
        "sizeKb": size_kb,
        "uploadedAt": iso(utc_now()),
        "text": text,
        "pagesText": payload.pages_text,
        "pageCount": payload.page_count,
        "parseStatus": payload.parse_status,
        "checksum": checksum,
    }


def summary_of(row: CaseRow) -> dict[str, Any]:
    recommendation = row.recommendation or {}
    decision = row.decision or {}
    return {
        "id": row.id,
        "ref": row.ref,
        "title": row.title,
        "type": row.type,
        "status": row.status,
        "priority": row.priority,
        "department": row.department,
        "applicant_name": row.applicant_name,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
        "has_recommendation": bool(recommendation),
        "has_decision": bool(decision),
        "decision": recommendation.get("decision"),
        "risk_level": recommendation.get("riskLevel"),
        "confidence": recommendation.get("confidence"),
    }


def detail_of(row: CaseRow, audit_count: int = 0) -> dict[str, Any]:
    return {
        "case": row.payload,
        "recommendation": row.recommendation,
        "decision": row.decision,
        "audit_count": audit_count,
    }
