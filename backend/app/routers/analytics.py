"""Portfolio and system analytics.

Every number here is computed from rows in this database. Agent "latency" is
deliberately absent: the service does not measure model latency because it does
not call a model. The UI's seeded latency baselines are labelled as such and
live in the frontend metrics module.
"""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.audit import verify_chain
from app.db import get_db
from app.engine.analysis import DECISION_LABEL
from app.models import AuditRow, CaseRow
from app.security import require_roles

router = APIRouter(prefix="/analytics", tags=["analytics"])

READERS = require_roles("intake_officer", "reviewing_officer", "supervisor", "auditor")
CLOSED = {"approved", "rejected", "escalated"}
AGENT_IDS = ["planner", "policy", "analyst", "risk", "verifier"]


def _rate(numerator: int, denominator: int) -> float:
    return round(numerator / denominator, 4) if denominator else 0.0


@router.get("/summary", summary="Portfolio, recommendation and audit metrics")
def summary(db: Session = Depends(get_db), _: dict = Depends(READERS)) -> dict:
    cases = db.execute(select(CaseRow)).scalars().all()
    audit = db.execute(select(AuditRow)).scalars().all()
    now = datetime.now(timezone.utc)

    by_status = Counter(row.status for row in cases)
    by_type = Counter(row.type for row in cases)
    by_priority = Counter(row.priority for row in cases)
    recommendations = [row.recommendation for row in cases if row.recommendation]
    decisions = [row.decision for row in cases if row.decision]

    decision_mix = Counter(rec["decision"] for rec in recommendations)
    risk_mix = Counter(rec["riskLevel"] for rec in recommendations)
    officer_actions = Counter(dec["action"] for dec in decisions)
    agreed = len([dec for dec in decisions if dec["agreedWithAi"]])

    overdue = 0
    for row in cases:
        if row.status in CLOSED:
            continue
        try:
            due = datetime.fromisoformat(row.payload["dueAt"].replace("Z", "+00:00"))
        except (KeyError, ValueError):
            continue
        if due < now:
            overdue += 1

    avg_confidence = round(
        sum(rec["confidence"] for rec in recommendations) / len(recommendations), 3
    ) if recommendations else None
    avg_risk = round(sum(rec["riskScore"] for rec in recommendations) / len(recommendations), 1) if recommendations else None

    stage_events = Counter(
        entry.actor_id for entry in audit if entry.category in {"agent", "retrieval", "recommendation"}
    )
    agents = [
        {
            "id": agent_id,
            "label": agent_id.capitalize(),
            "events": stage_events.get(agent_id, 0),
            "source": "measured from audit entries",
        }
        for agent_id in AGENT_IDS
    ]

    return {
        "generatedAt": now.isoformat().replace("+00:00", "Z"),
        "mode": "simulation",
        "portfolio": {
            "total": len(cases),
            "open": len(cases) - len([row for row in cases if row.status in CLOSED]),
            "decided": len([row for row in cases if row.decision]),
            "awaitingReview": by_status.get("awaiting_review", 0),
            "queued": by_status.get("queued", 0),
            "overdue": overdue,
            "byStatus": dict(by_status),
            "byType": dict(by_type),
            "byPriority": dict(by_priority),
            "avgConfidence": avg_confidence,
            "avgRiskScore": avg_risk,
        },
        "recommendations": {
            "count": len(recommendations),
            "decisionMix": {key: decision_mix.get(key, 0) for key in DECISION_LABEL},
            "riskMix": {key: risk_mix.get(key, 0) for key in ["low", "medium", "high", "critical"]},
            "conditionsRaised": sum(len(rec.get("conditions") or []) for rec in recommendations),
            "citationsVerified": sum(rec["verification"]["citationsVerified"] for rec in recommendations),
            "citationsChecked": sum(rec["verification"]["citationsChecked"] for rec in recommendations),
        },
        "human": {
            "signed": len(decisions),
            "actions": {key: officer_actions.get(key, 0) for key in ["approve", "edit", "escalate"]},
            "agreementRate": _rate(agreed, len(decisions)),
            "officers": sorted({dec["officerId"] for dec in decisions}),
        },
        "audit": {
            "entries": len(audit),
            "humanEntries": len([entry for entry in audit if entry.actor_type == "human"]),
            "agentEntries": len([entry for entry in audit if entry.actor_type == "agent"]),
            "chain": verify_chain(db),
        },
        "agents": agents,
        "provenance": {
            "portfolio": "computed from case rows in this database",
            "recommendations": "computed by the deterministic rules engine on stored documents",
            "agents": "event counts read from the audit trail; no model latency is claimed",
            "baselines": "the UI's seeded throughput and latency baselines are labelled demo values",
        },
    }
