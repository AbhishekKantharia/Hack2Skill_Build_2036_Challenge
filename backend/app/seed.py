"""Seed the demo dataset.

Mirrors `src/data/seed.ts`: the same nine cases, the same deterministic
recommendations and the same narrative audit trail, inserted in timestamp order
so the hash chain is built exactly as it would be by live activity.
"""

from __future__ import annotations

import copy
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.audit import append_audit
from app.corpus import default_officer, sample_cases, sample_pack
from app.engine.analysis import analyze_case
from app.models import CaseRow


def _root() -> dict[str, Any]:
    return sample_pack()["decisionMeta"]


def _minutes_after(iso_value: str, minutes: float) -> str:
    moment = datetime.fromisoformat(iso_value.replace("Z", "+00:00"))
    from datetime import timedelta

    return (moment + timedelta(minutes=minutes)).astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def seed_database(db: Session) -> int:
    existing = db.execute(select(func.count()).select_from(CaseRow)).scalar_one()
    if existing:
        return 0

    officer = default_officer()
    decision_meta = _root()
    drafts: list[dict[str, Any]] = []

    for raw in sample_cases():
        case = copy.deepcopy(raw)
        row = CaseRow(
            id=case["id"],
            ref=case["ref"],
            title=case["title"],
            type=case["type"],
            status=case["status"],
            priority=case["priority"],
            department=case["department"],
            applicant_name=case["applicant"]["name"],
            created_at=case["createdAt"],
            updated_at=case["lastActivityAt"],
            payload=case,
            recommendation=None,
            decision=None,
        )

        drafts.append(
            {
                "ts": case["createdAt"],
                "case_id": case["id"],
                "case_ref": case["ref"],
                "actor_type": "human",
                "actor_id": "OFF-1077",
                "actor_name": "Ravi Menon · Intake Officer",
                "category": "case",
                "action": "Case registered",
                "detail": (
                    f'{case["ref"]} created from {case["channel"]}. Priority {case["priority"]}. '
                    f'SLA due {case["dueAt"][:10]}.'
                ),
                "meta": {"caseType": case["type"], "priority": case["priority"], "origin": "seed"},
            }
        )

        for document in case.get("documents", []):
            drafts.append(
                {
                    "ts": document["uploadedAt"],
                    "case_id": case["id"],
                    "case_ref": case["ref"],
                    "actor_type": "system",
                    "actor_id": "SYS-INGEST",
                    "actor_name": "Document ingestion service",
                    "category": "case",
                    "action": "Document parsed",
                    "detail": (
                        f'{document["name"]} · {document["sizeKb"]} KB · parse status '
                        f'{document["parseStatus"]} · checksum {document["checksum"]}.'
                    ),
                    "meta": {
                        "documentId": document["id"],
                        "kind": document["kind"],
                        "checksum": document["checksum"],
                        "checksumVerified": document["parseStatus"] == "parsed",
                    },
                }
            )

        if case["status"] in {"queued", "intake"}:
            db.add(row)
            continue

        analysis = analyze_case(case)
        recommendation = analysis["recommendation"]
        rec_at = _minutes_after(case["submittedAt"], 24)
        recommendation["generatedAt"] = rec_at
        row.recommendation = recommendation
        case["recommendation"] = recommendation
        case["runId"] = f'seed-run-{case["id"]}'

        checks = recommendation["rules"]
        passed = len([c for c in checks if c["status"] == "pass"])
        failed = [c for c in checks if c["status"] == "fail"]
        unknown = [c for c in checks if c["status"] == "unknown"]

        drafts.extend(
            [
                {
                    "ts": _minutes_after(case["submittedAt"], 6),
                    "case_id": case["id"],
                    "case_ref": case["ref"],
                    "actor_type": "agent",
                    "actor_id": "planner",
                    "actor_name": "Planner Agent",
                    "category": "agent",
                    "action": "Case decomposed",
                    "detail": (
                        f'5 workstreams created. Policy scope: {", ".join(case["policyCodes"])}. '
                        f'{len(case.get("documents", []))} documents registered for extraction.'
                    ),
                    "meta": {"mode": "simulation", "tasks": 5},
                },
                {
                    "ts": _minutes_after(case["submittedAt"], 9),
                    "case_id": case["id"],
                    "case_ref": case["ref"],
                    "actor_type": "agent",
                    "actor_id": "policy",
                    "actor_name": "Policy Researcher",
                    "category": "retrieval",
                    "action": "Policy sections retrieved",
                    "detail": (
                        f'{len(recommendation["policyRefs"])} sections retrieved. Top: '
                        + (
                            "; ".join(
                                f'{ref["code"]} §{ref["sectionId"]} ({round(ref["relevance"] * 100)}%)'
                                for ref in recommendation["policyRefs"][:3]
                            )
                            or "none"
                        )
                        + "."
                    ),
                    "meta": {"tool": "rag.search", "mode": "simulation"},
                },
                {
                    "ts": _minutes_after(case["submittedAt"], 12),
                    "case_id": case["id"],
                    "case_ref": case["ref"],
                    "actor_type": "agent",
                    "actor_id": "analyst",
                    "actor_name": "Data Analyst",
                    "category": "agent",
                    "action": "Records cross-checked",
                    "detail": (
                        f'{len(checks)} rule inputs mapped. {len(recommendation["contradictions"])} '
                        f'contradiction(s), {len(recommendation["missing"])} evidence gap(s). '
                        f'{recommendation["verification"]["documentQuotes"]} quotations traced to source documents.'
                    ),
                    "meta": {
                        "tool": "records.crosscheck",
                        "contradictions": len(recommendation["contradictions"]),
                        "missing": len(recommendation["missing"]),
                    },
                },
                {
                    "ts": _minutes_after(case["submittedAt"], 15),
                    "case_id": case["id"],
                    "case_ref": case["ref"],
                    "actor_type": "agent",
                    "actor_id": "risk",
                    "actor_name": "Risk Assessor",
                    "category": "agent",
                    "action": "Rules evaluated",
                    "detail": (
                        f'{passed} passed · {len(failed)} failed · {len(unknown)} unverified. Weighted risk '
                        f'{recommendation["riskScore"]}/100 ({recommendation["riskLevel"]}).'
                    ),
                    "meta": {"tool": "rules.evaluate", "riskScore": recommendation["riskScore"]},
                },
                {
                    "ts": rec_at,
                    "case_id": case["id"],
                    "case_ref": case["ref"],
                    "actor_type": "agent",
                    "actor_id": "verifier",
                    "actor_name": "Verifier Agent",
                    "category": "recommendation",
                    "action": "Recommendation generated",
                    "detail": (
                        f'{recommendation["headline"]}. Confidence '
                        f'{round(recommendation["confidence"] * 100)}%. '
                        f'{recommendation["verification"]["citationsVerified"]}/'
                        f'{recommendation["verification"]["citationsChecked"]} citations verified. '
                        f'Engine {recommendation["engine"]} (simulation).'
                    ),
                    "meta": {
                        "decision": recommendation["decision"],
                        "confidence": recommendation["confidence"],
                        "riskScore": recommendation["riskScore"],
                        "checksum": recommendation["verification"]["checksum"],
                        "mode": "simulation",
                    },
                },
            ]
        )

        meta = decision_meta.get(case["id"])
        if meta:
            decision_ts = _minutes_after(case["submittedAt"], meta["decidedHoursAfterSubmission"] * 60)
            decision = {
                "id": f'decision-{case["id"]}',
                "caseId": case["id"],
                "recommendationId": recommendation["id"],
                "action": meta["action"],
                "finalDecision": meta["finalDecision"],
                "officerId": officer["id"],
                "officerName": officer["name"],
                "officerTitle": officer["title"],
                "officerRole": officer["role"],
                "timestamp": decision_ts,
                "reasoning": meta["reasoning"],
                "editedSummary": meta.get("editedSummary"),
                "editedConditions": meta.get("editedConditions") or [],
                "escalatedTo": meta.get("escalatedTo"),
                "agreedWithAi": meta["agreedWithAi"],
                "attribution": (
                    f'Digitally signed by {officer["name"]} ({officer["id"]}) · session verified · '
                    "immutable audit entry"
                ),
            }
            row.decision = decision
            row.updated_at = decision_ts
            case["decision"] = decision
            case["lastActivityAt"] = decision_ts
            drafts.append(
                {
                    "ts": decision_ts,
                    "case_id": case["id"],
                    "case_ref": case["ref"],
                    "actor_type": "human",
                    "actor_id": decision["officerId"],
                    "actor_name": f'{decision["officerName"]} · {decision["officerTitle"]}',
                    "category": "human",
                    "action": (
                        "Case escalated"
                        if meta["action"] == "escalate"
                        else "Recommendation edited and approved"
                        if meta["action"] == "edit"
                        else "Decision confirmed"
                    ),
                    "detail": (
                        f'{meta["reasoning"]} Final outcome: {meta["finalDecision"]}.'
                        + (f' Edited summary: {meta["editedSummary"]}' if meta.get("editedSummary") else "")
                        + (f' Escalated to {meta["escalatedTo"]}.' if meta.get("escalatedTo") else "")
                        + " AI alignment: "
                        + ("accepted as recommended" if meta["agreedWithAi"] else "officer changed the recommendation")
                        + "."
                    ),
                    "meta": {
                        "finalDecision": meta["finalDecision"],
                        "agreedWithAi": meta["agreedWithAi"],
                        "recommendationId": recommendation["id"],
                        "origin": "seed",
                    },
                }
            )
        else:
            row.updated_at = rec_at
            case["lastActivityAt"] = rec_at

        db.add(row)

    drafts.sort(key=lambda draft: draft["ts"])
    for draft in drafts:
        append_audit(db, **draft)

    db.flush()
    return len(sample_cases())
