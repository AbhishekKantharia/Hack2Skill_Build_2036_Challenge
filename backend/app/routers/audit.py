"""Audit trail endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.audit import entry_to_dict, verify_chain
from app.db import get_db
from app.models import AuditRow
from app.schemas import ChainVerification
from app.security import require_roles

router = APIRouter(prefix="/audit", tags=["audit"])

AUDITORS = require_roles("reviewing_officer", "supervisor", "auditor")


@router.get("", summary="Read the audit trail")
def list_audit(
    case_id: str | None = Query(default=None, alias="caseId"),
    actor: str | None = Query(default=None, description="Actor id or substring of the actor name"),
    category: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: dict = Depends(AUDITORS),
) -> dict:
    stmt = select(AuditRow)
    if case_id:
        stmt = stmt.where(AuditRow.case_id == case_id)
    if actor:
        like = f"%{actor.strip()}%"
        stmt = stmt.where(AuditRow.actor_id.ilike(like) | AuditRow.actor_name.ilike(like))
    if category:
        stmt = stmt.where(AuditRow.category == category)
    rows = db.execute(stmt.order_by(AuditRow.seq.desc()).offset(offset).limit(limit)).scalars().all()
    return {
        "entries": [entry_to_dict(row) for row in rows],
        "order": "newest-first",
        "chain": verify_chain(db),
    }


@router.get("/verify", response_model=ChainVerification, summary="Recompute the hash chain")
def verify(db: Session = Depends(get_db), _: dict = Depends(AUDITORS)) -> ChainVerification:
    return ChainVerification(**verify_chain(db))


@router.get("/export", summary="Export the full trail with chain metadata")
def export_audit(db: Session = Depends(get_db), _: dict = Depends(AUDITORS)) -> dict:
    rows = db.execute(select(AuditRow).order_by(AuditRow.seq.asc())).scalars().all()
    chain = verify_chain(db)
    return {
        "exportedAt": entry_to_dict(rows[-1])["ts"] if rows else None,
        "format": "agentgrid-audit-v1",
        "genesisHash": "0" * 64,
        "headHash": rows[-1].hash if rows else None,
        "chain": chain,
        "entries": [entry_to_dict(row) for row in rows],
    }
