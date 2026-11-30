"""Append-only, hash-chained audit trail.

Each entry hashes a canonical serialisation of its own fields plus the previous
entry's hash, so any edit to a stored row invalidates every later link. This is
the mechanism the UI's "verify chain" control describes; the API exposes the
same verification over HTTP.

A production deployment would make the table append-only at the database level
and anchor the head hash in a separate, write-once store. That hardening is
documented rather than simulated here.
"""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AuditRow

GENESIS_HASH = "0" * 64
HASHED_FIELDS = (
    "id",
    "seq",
    "ts",
    "caseId",
    "caseRef",
    "actorType",
    "actorId",
    "actorName",
    "category",
    "action",
    "detail",
    "meta",
    "prevHash",
)


def _canonical(payload: dict[str, Any]) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def compute_hash(entry: dict[str, Any]) -> str:
    body = {field: entry.get(field) for field in HASHED_FIELDS}
    return hashlib.sha256(_canonical(body).encode("utf-8")).hexdigest()


def entry_to_dict(row: AuditRow) -> dict[str, Any]:
    return {
        "id": row.id,
        "seq": row.seq,
        "ts": row.ts,
        "caseId": row.case_id,
        "caseRef": row.case_ref,
        "actorType": row.actor_type,
        "actorId": row.actor_id,
        "actorName": row.actor_name,
        "category": row.category,
        "action": row.action,
        "detail": row.detail,
        "meta": row.meta or {},
        "prevHash": row.prev_hash,
        "hash": row.hash,
    }


def append_audit(
    db: Session,
    *,
    actor_type: str,
    actor_id: str,
    actor_name: str,
    category: str,
    action: str,
    detail: str,
    case_id: str | None = None,
    case_ref: str | None = None,
    meta: dict[str, Any] | None = None,
    ts: str | None = None,
) -> AuditRow:
    head = db.execute(select(AuditRow).order_by(AuditRow.seq.desc()).limit(1)).scalar_one_or_none()
    seq = head.seq + 1 if head else 1
    prev_hash = head.hash if head else GENESIS_HASH
    entry = {
        "id": f"aud-{uuid.uuid4().hex[:12]}",
        "seq": seq,
        "ts": ts or datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "caseId": case_id,
        "caseRef": case_ref,
        "actorType": actor_type,
        "actorId": actor_id,
        "actorName": actor_name,
        "category": category,
        "action": action,
        "detail": detail,
        "meta": meta or {},
        "prevHash": prev_hash,
    }
    row = AuditRow(
        seq=seq,
        id=entry["id"],
        ts=entry["ts"],
        case_id=case_id,
        case_ref=case_ref,
        actor_type=actor_type,
        actor_id=actor_id,
        actor_name=actor_name,
        category=category,
        action=action,
        detail=detail,
        meta=entry["meta"],
        prev_hash=prev_hash,
        hash=compute_hash(entry),
    )
    db.add(row)
    db.flush()
    return row


def verify_chain(db: Session) -> dict[str, Any]:
    rows = db.execute(select(AuditRow).order_by(AuditRow.seq.asc())).scalars().all()
    previous = GENESIS_HASH
    for row in rows:
        entry = entry_to_dict(row)
        if entry["prevHash"] != previous:
            return {
                "valid": False,
                "checked": row.seq - 1,
                "entries": len(rows),
                "brokenAtSeq": row.seq,
                "message": f"Entry #{row.seq} does not link to the previous hash.",
            }
        if compute_hash(entry) != row.hash:
            return {
                "valid": False,
                "checked": row.seq - 1,
                "entries": len(rows),
                "brokenAtSeq": row.seq,
                "message": f"Entry #{row.seq} fails hash recomputation.",
            }
        previous = row.hash
    return {
        "valid": True,
        "checked": len(rows),
        "entries": len(rows),
        "brokenAtSeq": None,
        "message": f"{len(rows)} entries verified from genesis to head.",
    }
