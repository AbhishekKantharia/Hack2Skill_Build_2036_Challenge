"""End-to-end API tests against a throwaway database."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.db import Base, engine
from app.main import app, bootstrap


@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    bootstrap()
    with TestClient(app) as test_client:
        yield test_client


def token(client: TestClient, role: str = "reviewing_officer") -> str:
    response = client.post("/api/auth/token", json={"role": role})
    assert response.status_code == 200, response.text
    return response.json()["accessToken"]


def auth(client: TestClient, role: str = "reviewing_officer") -> dict[str, str]:
    return {"Authorization": f"Bearer {token(client, role)}"}


def test_health_discloses_simulation(client: TestClient) -> None:
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert body["mode"] == "simulation"
    assert body["policyInstruments"] == 7
    assert "No hosted language model" in body["disclosure"]


def test_token_round_trip_and_roles(client: TestClient) -> None:
    headers = auth(client, "auditor")
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["role"] == "auditor"
    assert me.json()["id"] == "OFF-1042"


def test_unauthenticated_and_unknown_token_are_rejected(client: TestClient) -> None:
    assert client.get("/api/cases").status_code == 401
    bad = client.get("/api/cases", headers={"Authorization": "Bearer not-a-token"})
    assert bad.status_code == 401


def test_seeded_portfolio_and_chain(client: TestClient) -> None:
    headers = auth(client)
    cases = client.get("/api/cases", headers=headers).json()
    assert len(cases) == 9
    verify = client.get("/api/audit/verify", headers=headers).json()
    assert verify["valid"] is True
    assert verify["entries"] >= 9 * 3


def test_auditor_cannot_register_or_decide(client: TestClient) -> None:
    headers = auth(client, "auditor")
    create = client.post(
        "/api/cases",
        headers=headers,
        json={"title": "Blocked case", "type": "permit", "applicant": {"name": "Blocked Applicant"}},
    )
    assert create.status_code == 403

    queue = client.get("/api/cases?status=awaiting_review", headers=headers).json()
    decision = client.post(
        f'/api/cases/{queue[0]["id"]}/decision',
        headers=headers,
        json={"action": "approve", "finalDecision": "approve", "reasoning": "x" * 40},
    )
    assert decision.status_code == 403


def test_intake_officer_cannot_sign(client: TestClient) -> None:
    headers = auth(client, "intake_officer")
    queue = client.get("/api/cases?status=awaiting_review", headers=headers).json()
    response = client.post(
        f'/api/cases/{queue[0]["id"]}/decision',
        headers=headers,
        json={"action": "approve", "finalDecision": "approve", "reasoning": "x" * 40},
    )
    assert response.status_code == 403
    assert "cannot sign a decision" in response.json()["detail"]


def test_full_lifecycle_create_upload_investigate_decide(client: TestClient) -> None:
    headers = auth(client, "reviewing_officer")
    created = client.post(
        "/api/cases",
        headers=headers,
        json={
            "title": "Trade licence renewal for a lakeside kitchen",
            "type": "permit",
            "priority": "high",
            "applicant": {
                "name": "Lakeside Foods Private Limited",
                "entityType": "company",
                "contact": "compliance@lakeside.example.in",
            },
            "description": "Renewal with a lapsed fire safety NOC.",
            "policyCodes": ["AG-PER-004", "AG-DOC-003"],
            "declaredFacts": {"zoning_class": "Commercial", "fee_paid": True},
        },
    )
    assert created.status_code == 201, created.text
    case = created.json()["case"]
    assert case["status"] == "queued"
    assert case["ref"].startswith("AG-2026-")

    document = client.post(
        f'/api/cases/{case["id"]}/documents',
        headers=headers,
        json={
            "name": "fire-noc.txt",
            "kind": "txt",
            "text": (
                "Fire NOC Certificate\n"
                "Fire NOC expiry: 2025-11-30\n"
                "Fee paid: Yes\n"
                "Ownership proof: Yes\n"
                "Identity verified: Yes\n"
            ),
        },
    )
    assert document.status_code == 200, document.text
    assert len(document.json()["case"]["documents"]) == 1

    investigation = client.post(f'/api/cases/{case["id"]}/investigate', headers=headers)
    assert investigation.status_code == 200, investigation.text
    body = investigation.json()
    recommendation = body["recommendation"]
    assert body["status"] == "awaiting_review"
    assert recommendation["decision"] == "approve_with_conditions"
    assert recommendation["mode"] == "simulation"
    assert any(item["quote"] == "Fire NOC expiry: 2025-11-30" for item in recommendation["evidence"])
    assert recommendation["conditions"]

    signed = client.post(
        f'/api/cases/{case["id"]}/decision',
        headers=headers,
        json={
            "action": "approve",
            "finalDecision": "approve_with_conditions",
            "reasoning": "Conditional approval with a 30-day cure period for the lapsed fire NOC.",
            "editedConditions": ["Submit renewed fire NOC within 30 days."],
        },
    )
    assert signed.status_code == 200, signed.text
    decision = signed.json()["decision"]
    assert decision["officerId"] == "OFF-1042"
    assert decision["officerRole"] == "reviewing_officer"
    assert decision["agreedWithAi"] is True
    assert signed.json()["status"] == "approved"

    verify = client.get("/api/audit/verify", headers=headers).json()
    assert verify["valid"] is True

    # A closed case cannot be signed twice or re-investigated.
    again = client.post(
        f'/api/cases/{case["id"]}/investigate', headers=headers
    )
    assert again.status_code == 409


def test_decision_requires_prior_investigation_and_reasoning(client: TestClient) -> None:
    headers = auth(client, "supervisor")
    created = client.post(
        "/api/cases",
        headers=headers,
        json={"title": "Uninvestigated case", "type": "grievance", "applicant": {"name": "Ward resident"}},
    )
    case_id = created.json()["case"]["id"]

    early = client.post(
        f"/api/cases/{case_id}/decision",
        headers=headers,
        json={"action": "approve", "finalDecision": "approve", "reasoning": "x" * 40},
    )
    assert early.status_code == 409

    client.post(
        f"/api/cases/{case_id}/documents",
        headers=headers,
        json={"name": "note.txt", "text": "Jurisdiction match: Yes\nField verification done: Yes\nSafety risk: No\n"},
    )
    client.post(f"/api/cases/{case_id}/investigate", headers=headers)

    weak = client.post(
        f"/api/cases/{case_id}/decision",
        headers=headers,
        json={"action": "approve", "finalDecision": "approve", "reasoning": "too short"},
    )
    assert weak.status_code == 422


def test_edit_requires_an_actual_edit(client: TestClient) -> None:
    headers = auth(client, "supervisor")
    queue = client.get("/api/cases?status=awaiting_review", headers=headers).json()
    response = client.post(
        f'/api/cases/{queue[0]["id"]}/decision',
        headers=headers,
        json={"action": "edit", "finalDecision": "approve", "reasoning": "y" * 40},
    )
    assert response.status_code == 422


def test_redaction_hides_identifiers_on_read(client: TestClient) -> None:
    headers = auth(client, "auditor")
    created = client.post(
        "/api/cases",
        headers=auth(client, "intake_officer"),
        json={
            "title": "Redaction check",
            "type": "benefits",
            "applicant": {"name": "Meera Krishnan", "contact": "meera.k@example.com"},
            "declaredFacts": {"annual_income": 160000},
        },
    )
    case_id = created.json()["case"]["id"]
    client.post(
        f"/api/cases/{case_id}/documents",
        headers=auth(client, "intake_officer"),
        json={"name": "aadhaar.txt", "text": "Aadhaar: 4821 7734 9012\nPhone: +91 98450 11223\n"},
    )
    redacted = client.get(f"/api/cases/{case_id}?redact=true", headers=headers).json()
    text = redacted["case"]["documents"][0]["text"]
    assert "9012" not in text
    assert "98450" not in text
    assert "••••" in text or "•" in text


def test_tampering_breaks_the_chain(client: TestClient) -> None:
    headers = auth(client, "supervisor")
    assert client.get("/api/audit/verify", headers=headers).json()["valid"] is True

    from sqlalchemy import select

    from app.db import SessionLocal
    from app.models import AuditRow

    with SessionLocal() as db:
        row = db.execute(select(AuditRow).order_by(AuditRow.seq.asc())).scalars().first()
        row.detail = row.detail + " (edited after the fact)"
        db.commit()

    verify = client.get("/api/audit/verify", headers=headers).json()
    assert verify["valid"] is False
    assert verify["brokenAtSeq"] == 1


def test_unknown_case_returns_404(client: TestClient) -> None:
    response = client.get("/api/cases/case-does-not-exist", headers=auth(client))
    assert response.status_code == 404


def test_invalid_document_rejected(client: TestClient) -> None:
    headers = auth(client, "reviewing_officer")
    case_id = client.get("/api/cases?status=queued", headers=headers).json()[0]["id"]
    response = client.post(
        f"/api/cases/{case_id}/documents",
        headers=headers,
        json={"name": "empty.pdf", "kind": "pdf", "text": ""},
    )
    assert response.status_code == 422
