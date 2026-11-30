"""Human decision endpoints — the only place a case can be closed."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.audit import append_audit, entry_to_dict
from app.db import get_db
from app.engine.analysis import DECISION_LABEL
from app.models import CaseRow
from app.routers.cases import CLOSED, get_case_or_404
from app.schemas import DecisionIn, DecisionResponse
from app.security import require_decision_authority
from app.services import iso, touch, utc_now

router = APIRouter(prefix="/cases", tags=["decisions"])

STATUS_BY_DECISION = {
    "approve": "approved",
    "approve_with_conditions": "approved",
    "request_information": "returned",
    "reject": "rejected",
    "escalate": "escalated",
}


@router.post("/{case_id}/decision", response_model=DecisionResponse, summary="Sign a human decision")
def sign_decision(
    case_id: str,
    payload: DecisionIn,
    db: Session = Depends(get_db),
    officer: dict = Depends(require_decision_authority),
) -> DecisionResponse:
    row: CaseRow = get_case_or_404(db, case_id)
    if not row.recommendation:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Run the investigation before signing a decision.",
        )
    if row.status in CLOSED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"This case is already closed as {row.status}.",
        )

    recommendation = row.recommendation
    agreed = payload.action != "edit" and payload.final_decision == recommendation["decision"]
    timestamp = iso(utc_now())
    decision = {
        "id": f"dec-{uuid.uuid4().hex[:10]}",
        "caseId": row.id,
        "recommendationId": recommendation["id"],
        "action": payload.action,
        "finalDecision": payload.final_decision,
        "officerId": officer["id"],
        "officerName": officer["name"],
        "officerTitle": officer["title"],
        "officerRole": officer["role"],
        "timestamp": timestamp,
        "reasoning": payload.reasoning,
        "editedSummary": payload.edited_summary,
        "editedConditions": payload.edited_conditions,
        "escalatedTo": payload.escalated_to,
        "agreedWithAi": agreed,
        "attribution": (
            f'Digitally signed by {officer["name"]} ({officer["id"]}) · role {officer["role"]} · '
            "immutable audit entry"
        ),
    }
    row.decision = decision
    new_status = STATUS_BY_DECISION[payload.final_decision]
    touch(row, status=new_status)

    action_label = {
        "approve": "Decision confirmed",
        "edit": "Recommendation edited and approved",
        "escalate": "Case escalated",
    }[payload.action]
    audit_row = append_audit(
        db,
        case_id=row.id,
        case_ref=row.ref,
        actor_type="human",
        actor_id=officer["id"],
        actor_name=f'{officer["name"]} · {officer["title"]}',
        category="human",
        action=action_label,
        detail=(
            f'{payload.reasoning} Final outcome: {DECISION_LABEL[payload.final_decision]}.'
            + (f' Edited summary: {payload.edited_summary}' if payload.edited_summary else "")
            + (f' Edited conditions: {"; ".join(payload.edited_conditions)}' if payload.edited_conditions else "")
            + (f' Escalated to {payload.escalated_to}.' if payload.escalated_to else "")
            + " AI alignment: "
            + ("accepted as recommended" if agreed else "officer changed the recommendation")
            + "."
        ),
        meta={
            "finalDecision": payload.final_decision,
            "action": payload.action,
            "agreedWithAi": agreed,
            "recommendationId": recommendation["id"],
            "officerRole": officer["role"],
            "previousStatus": "awaiting_review",
            "newStatus": new_status,
        },
    )
    append_audit(
        db,
        case_id=row.id,
        case_ref=row.ref,
        actor_type="system",
        actor_id="SYS-FEEDBACK",
        actor_name="Alignment telemetry",
        category="feedback",
        action="Officer alignment signal recorded",
        detail=(
            f'Officer {"accepted" if agreed else "diverged from"} the recommended outcome '
            f'({recommendation["decision"]} → {payload.final_decision}). Signal stored for evaluation only; '
            "it never changes the signed decision."
        ),
        meta={
            "recommendationDecision": recommendation["decision"],
            "finalDecision": payload.final_decision,
            "agreedWithAi": agreed,
            "decisionId": decision["id"],
        },
    )
    db.commit()
    db.refresh(row)

    return DecisionResponse(
        case_id=row.id,
        ref=row.ref,
        status=row.status,
        decision=decision,
        audit_entry=entry_to_dict(audit_row),
    )
