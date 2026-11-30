"""Deterministic decision engine — a faithful port of `src/lib/analysis.ts`.

The API exposes the same checks, evidence links, risk factors and confidence
calculation as the browser build, so a recommendation produced here can be
audited against the UI's numbers. No language model is involved.
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timezone
from typing import Any

from app.corpus import case_type_meta, policies_for_case
from app.engine.extraction import ExtractionResult, extract_case_facts, key_label
from app.engine.retrieval import retrieve_policies
from app.engine.rules import clamp, evaluate_rule, format_fact, pct, risk_level_from, round_half_up

DECISION_HEADLINE = {
    "approve": "Approve application",
    "approve_with_conditions": "Approve with conditions",
    "request_information": "Request additional information",
    "escalate": "Escalate for senior review",
    "reject": "Reject application",
}

DECISION_LABEL = {
    "approve": "Approve",
    "approve_with_conditions": "Conditional approval",
    "request_information": "Request information",
    "escalate": "Escalate",
    "reject": "Reject",
}

DECISION_EXPLANATION = {
    "approve": (
        "All material and blocking conditions are satisfied on the current evidence, so approval is "
        "recommended."
    ),
    "approve_with_conditions": (
        "The identified exceptions are material but curable under the cited provisions, so a conditional "
        "approval is recommended with written conditions."
    ),
    "request_information": (
        "At least one material condition cannot be verified from the current file. An information request is "
        "recommended rather than an uninformed decision."
    ),
    "escalate": (
        "A blocking exception or critical risk is present. The case is outside the delegated authority of an "
        "automated or first-line determination and requires senior review."
    ),
    "reject": (
        "A disqualifying condition is established on the evidence. Approval is not legally available on the "
        "current record."
    ),
}

BASE_RISK = {"permit": 12, "benefits": 10, "grievance": 8, "compliance": 24, "verification": 10}
PRIORITY_POINTS = {"low": 0, "medium": 2, "high": 6, "critical": 10}


def _checksum(parts: list[str]) -> str:
    return hashlib.sha256("|".join(parts).encode("utf-8")).hexdigest()[:16]


def _build_checks(case: dict[str, Any], extraction: ExtractionResult) -> list[dict[str, Any]]:
    checks: list[dict[str, Any]] = []
    for policy in policies_for_case(case.get("policyCodes") or []):
        for rule in policy.get("rules", []):
            section = next((s for s in policy["sections"] if s["id"] == rule.get("sectionId")), None)
            status = evaluate_rule(rule, extraction.facts)
            provenance = extraction.provenance.get(rule.get("factKey"))
            display = format_fact(rule["factKey"], provenance["value"]) if provenance else "not recorded"
            if status == "pass":
                if provenance and provenance["source"] == "document":
                    detail = (
                        f'{rule["passDetail"]} Evidence: {display} '
                        f'({provenance["documentName"]}, {provenance["location"]}).'
                    )
                else:
                    detail = f'{rule["passDetail"]} Recorded value: {display}.'
            elif status == "fail":
                where = f' ({provenance["documentName"]}, {provenance["location"]})' if provenance else ""
                detail = f'{rule["failureDetail"]} Recorded: {display}{where}.'
            else:
                detail = (
                    f'No verifiable “{key_label(rule["factKey"])}” was found in the submitted file. '
                    f'{rule.get("question") or "Additional documentary verification is required."}'
                )
            checks.append(
                {
                    "id": rule["id"],
                    "title": rule["title"],
                    "description": rule["description"],
                    "severity": rule["severity"],
                    "status": status,
                    "detail": detail,
                    "factKey": rule["factKey"],
                    "value": extraction.facts.get(rule["factKey"]),
                    "weight": rule["weight"],
                    "policyCode": policy["code"],
                    "policyTitle": policy["title"],
                    "sectionId": rule["sectionId"],
                    "sectionTitle": section["heading"] if section else "Policy section",
                    "question": rule.get("question"),
                    "condition": rule.get("condition"),
                    "hard": bool(rule.get("hard")),
                }
            )
    return checks


def analyze_case(case: dict[str, Any], now: datetime | None = None) -> dict[str, Any]:
    now = now or datetime.now(timezone.utc)
    policies = policies_for_case(case.get("policyCodes") or [])
    extraction = extract_case_facts(case, now=now)
    retrieval = retrieve_policies(case, policies, limit=6)
    checks = _build_checks(case, extraction)
    contradictions = extraction.contradictions

    failed = [c for c in checks if c["status"] == "fail"]
    unknown = [c for c in checks if c["status"] == "unknown"]
    blocking_fail = [c for c in failed if c["severity"] == "blocking"]
    blocking_unknown = [c for c in unknown if c["severity"] == "blocking"]
    material_fail = [c for c in failed if c["severity"] == "material"]
    material_unknown = [c for c in unknown if c["severity"] == "material"]
    advisory_fail = [c for c in failed if c["severity"] == "advisory"]
    hard_fail = [c for c in failed if c.get("hard")]

    risk_factors: list[dict[str, Any]] = [
        {
            "id": "risk-baseline",
            "label": f'Inherent {case_type_meta().get(case.get("type", ""), {}).get("label", case.get("type", "")).lower()} complexity',
            "points": BASE_RISK.get(case.get("type"), 10),
            "kind": "baseline",
        }
    ]
    priority_points = PRIORITY_POINTS.get(case.get("priority"), 2)
    if priority_points > 0:
        risk_factors.append(
            {
                "id": "risk-priority",
                "label": f'{str(case.get("priority", "medium")).capitalize()} priority queue',
                "points": priority_points,
                "kind": "priority",
            }
        )
    for check in failed:
        weight = 1 if check["severity"] == "blocking" else 0.85 if check["severity"] == "material" else 0.5
        risk_factors.append(
            {
                "id": f'risk-rule-{check["id"]}',
                "label": f'Policy exception: {check["title"]}',
                "points": round_half_up(check["weight"] * weight),
                "kind": "rule",
            }
        )
    if hard_fail:
        risk_factors.append(
            {
                "id": "risk-hard",
                "label": "Disqualifying condition established",
                "points": 20,
                "kind": "rule",
            }
        )
    for index, contradiction in enumerate(contradictions):
        risk_factors.append(
            {
                "id": f"risk-con-{index}",
                "label": f'Evidence conflict: {contradiction["label"]}',
                "points": 9 if contradiction["severity"] == "material" else 3,
                "kind": "contradiction",
            }
        )
    for check in unknown:
        risk_factors.append(
            {
                "id": f'risk-unknown-{check["id"]}',
                "label": f'Unverified condition: {check["title"]}',
                "points": 6 if check["severity"] == "blocking" else 3 if check["severity"] == "material" else 1,
                "kind": "missing",
            }
        )
    unreadable = extraction.unreadable_docs
    if unreadable > 0:
        risk_factors.append(
            {
                "id": "risk-parse",
                "label": f'{unreadable} unreadable document{"s" if unreadable > 1 else ""}',
                "points": min(16, unreadable * 8),
                "kind": "parsing",
            }
        )

    risk_score = int(clamp(round_half_up(sum(f["points"] for f in risk_factors)), 4, 98))
    risk_level = risk_level_from(risk_score)

    if hard_fail:
        decision = "reject"
    elif blocking_fail:
        decision = "escalate"
    elif risk_level == "critical":
        decision = "escalate"
    elif blocking_unknown:
        decision = "request_information"
    elif material_fail:
        decision = "approve_with_conditions"
    elif material_unknown:
        decision = "request_information"
    elif any(c.get("condition") for c in advisory_fail):
        decision = "approve_with_conditions"
    elif unknown:
        decision = "request_information"
    else:
        decision = "approve"

    missing: list[dict[str, Any]] = []
    for check in unknown:
        missing_id = f'missing-{check["factKey"]}'
        if any(m["id"] == missing_id for m in missing):
            continue
        question = check.get("question") or f"Verification required for {key_label(check['factKey'])}."
        missing.append(
            {
                "id": missing_id,
                "label": check["title"],
                "detail": f'{question} Cited: {check["policyCode"]} §{check["sectionId"]}.',
                "blocking": check["severity"] == "blocking",
                "kind": "verification",
            }
        )
    documents = case.get("documents") or []
    if not documents:
        missing.append(
            {
                "id": "missing-documents",
                "label": "No supporting documents",
                "detail": (
                    "No documents are attached to this case. The recommendation is based on declared fields "
                    "only and cannot be treated as evidence-verified."
                ),
                "blocking": True,
                "kind": "document",
            }
        )
    for doc in documents:
        if doc.get("parseStatus", "parsed") == "parsed":
            continue
        missing.append(
            {
                "id": f'missing-doc-{doc.get("id")}',
                "label": f'Unreadable document: {doc.get("name")}',
                "detail": (
                    "The document could not be parsed into text. Upload a text layer or run OCR before relying "
                    "on it as evidence."
                ),
                "blocking": all(d.get("parseStatus", "parsed") != "parsed" for d in documents),
                "kind": "document",
            }
        )

    evidence: list[dict[str, Any]] = []
    for check in checks:
        provenance = extraction.provenance.get(check["factKey"])
        verified = bool(provenance and provenance["source"] == "document" and provenance.get("quote"))
        evidence.append(
            {
                "id": f'ev-{check["id"]}',
                "kind": (
                    "document"
                    if provenance and provenance["source"] == "document"
                    else "system"
                    if provenance and provenance["source"] == "system"
                    else "declared"
                ),
                "label": f'{check["title"]} — {"satisfied" if check["status"] == "pass" else "exception" if check["status"] == "fail" else "unverified"}',
                "quote": provenance.get("quote") if provenance else None,
                "sourceName": provenance["documentName"] if provenance else "No documentary source",
                "sourceId": provenance.get("documentId") if provenance else None,
                "location": provenance["location"] if provenance else "—",
                "policyCode": check["policyCode"],
                "supports": "supports" if check["status"] == "pass" else "contradicts" if check["status"] == "fail" else "neutral",
                "verification": (
                    "verified"
                    if verified or (provenance and provenance["source"] == "system")
                    else "declared"
                    if provenance
                    else "unverified"
                ),
            }
        )

    policy_refs = [
        {
            "code": hit["policyCode"],
            "title": hit["policyTitle"],
            "sectionId": hit["sectionId"],
            "sectionTitle": hit["sectionTitle"],
            "excerpt": hit["excerpt"],
            "relevance": hit["score"],
        }
        for hit in retrieval
    ]

    document_quotes = len([e for e in evidence if e["kind"] == "document" and e["quote"]])
    verified_checks = [c for c in checks if extraction.provenance.get(c["factKey"])]
    unverified_claims = len(unknown) + len([e for e in evidence if e["verification"] == "unverified"])

    coverage = len(verified_checks) / len(checks) if checks else 0
    confidence = 0.56 + coverage * 0.42
    for check in unknown:
        confidence -= 0.08 if check["severity"] == "blocking" else 0.045 if check["severity"] == "material" else 0.02
    for contradiction in contradictions:
        confidence -= 0.06 if contradiction["severity"] == "material" else 0.025
    confidence -= unreadable * 0.06
    if not documents:
        confidence -= 0.18
    confidence = round_half_up(clamp(confidence, 0.31, 0.97) * 100) / 100

    passed = len([c for c in checks if c["status"] == "pass"])
    type_label = case_type_meta().get(case.get("type", ""), {}).get("label", case.get("type", ""))
    fragments = [f'{case.get("ref")} · {(case.get("applicant") or {}).get("name", "")} — {type_label.lower()} assessed against {len(policies)} policy instrument{"s" if len(policies) != 1 else ""}.']
    fragments.append(
        f'{passed}/{len(checks)} checks passed'
        + (f', {len(failed)} exception{"s" if len(failed) != 1 else ""} identified' if failed else "")
        + (f', {len(contradictions)} evidence conflict{"s" if len(contradictions) != 1 else ""} detected' if contradictions else "")
        + "."
    )
    fragments.append(DECISION_EXPLANATION[decision])
    fragments.append(f"Risk is assessed at {risk_score}/100 ({risk_level}); evidence-backed confidence is {pct(confidence)}.")
    summary = " ".join(fragments)

    rationale: list[str] = []
    for check in failed[:4]:
        rationale.append(
            f'{check["title"]}: {check["detail"]} Authority: {check["policyCode"]} §{check["sectionId"]}.'
        )
    for contradiction in contradictions[:3]:
        rationale.append(
            f'Contradiction in {contradiction["label"]}: “{contradiction["valueA"]}” vs “{contradiction["valueB"]}”. '
            f'{contradiction["detail"]}'
        )
    if missing:
        rationale.append(
            f'{len(missing)} information gap{"s" if len(missing) != 1 else ""} recorded, including '
            f'{missing[0]["label"].lower()}. Gaps are not inferred away — they reduce confidence and, where '
            "blocking, prevent a favourable decision."
        )
    if not failed and not contradictions and not missing:
        rationale.append(
            f'All {len(checks)} policy checks satisfied with documentary or system evidence. No contradictions were '
            f'found across {extraction.parsed_docs} parsed document{"s" if extraction.parsed_docs != 1 else ""}.'
        )
    rationale.append(
        f'Confidence {pct(confidence)} derives from {"complete" if coverage == 1 else pct(coverage)} field-to-source '
        f'coverage across {len(checks)} checks, {document_quotes} document quotations and {len(policy_refs)} policy '
        "sections. "
        + (
            "Contradictions and unverified claims reduce the confidence score."
            if contradictions or unknown
            else "No unverified material claims remain."
        )
    )

    conditions: list[str] = []
    if decision == "approve_with_conditions":
        for check in failed:
            if check.get("condition"):
                conditions.append(f'{check["condition"]} ({check["policyCode"]} §{check["sectionId"]})')
        if not conditions:
            conditions.append("Compliance with all cited policy sections is to be confirmed at the next inspection.")

    agent_findings = [
        {
            "agent": "planner",
            "label": "Case plan",
            "status": "attention" if unreadable else "clear",
            "detail": (
                f'Decomposed into 5 workstreams · {len(policies)} policy instruments in scope · '
                f'{len(documents)} documents registered.'
            ),
        },
        {
            "agent": "policy",
            "label": "Policy retrieval",
            "status": "clear" if retrieval else "attention",
            "detail": (
                f'{len(retrieval)} sections retrieved; highest lexical relevance '
                f'{pct(retrieval[0]["score"]) if retrieval else "0%"}.'
            ),
        },
        {
            "agent": "analyst",
            "label": "Record analysis",
            "status": (
                "blocked"
                if any(c["severity"] == "material" for c in contradictions)
                else "attention"
                if missing
                else "clear"
            ),
            "detail": (
                f'{extraction.extracted_fields} fields extracted from {extraction.parsed_docs}/{len(documents)} '
                f'documents · {len(contradictions)} contradiction(s) · {len(missing)} gap(s).'
            ),
        },
        {
            "agent": "risk",
            "label": "Risk assessment",
            "status": "blocked" if risk_level == "critical" else "attention" if risk_level == "high" else "clear",
            "detail": (
                f'Risk {risk_score}/100 ({risk_level}) · {len(blocking_fail)} blocking, '
                f'{len(material_fail)} material exception(s).'
            ),
        },
        {
            "agent": "verifier",
            "label": "Evidence verification",
            "status": "attention" if unverified_claims else "clear",
            "detail": (
                f'{len(verified_checks)}/{len(checks)} checks traced to source · {document_quotes} document quotes · '
                f'{unverified_claims} unverified claim(s).'
            ),
        },
    ]

    verification = {
        "citationsChecked": len(checks) + len(policy_refs),
        "citationsVerified": len(verified_checks) + len(policy_refs),
        "unverifiedClaims": unverified_claims,
        "policySections": len(policy_refs),
        "documentQuotes": document_quotes,
        "checksum": _checksum(
            [case.get("id", "")]
            + [f'{p["code"]}§{p["sectionId"]}' for p in policy_refs]
            + [f'{e["id"]}:{e["quote"] or e["verification"]}' for e in evidence]
            + [f'{c["id"]}:{c["status"]}:{c["value"]}' for c in checks]
        ),
    }

    generated_at = now.isoformat().replace("+00:00", "Z")
    fingerprint = _checksum(
        [case.get("id", "")] + [c["status"] for c in checks] + [str(len(contradictions))]
    )[:6]
    recommendation = {
        "id": f'rec-{case.get("id", "case")}-{fingerprint}',
        "caseId": case.get("id"),
        "generatedAt": generated_at,
        "decision": decision,
        "headline": DECISION_HEADLINE[decision],
        "summary": summary,
        "rationale": rationale,
        "conditions": conditions,
        "confidence": confidence,
        "riskScore": risk_score,
        "riskLevel": risk_level,
        "rules": checks,
        "evidence": evidence,
        "policyRefs": policy_refs,
        "contradictions": contradictions,
        "missing": missing,
        "riskFactors": risk_factors,
        "agentFindings": agent_findings,
        "verification": verification,
        "mode": "simulation",
        "engine": "agentgrid-deterministic-rules-v1",
        "disclaimer": (
            "Demonstration output generated by a deterministic local rules + retrieval engine. No LLM was "
            "invoked. Policy corpus and documents are labelled demo data."
        ),
    }

    return {
        "caseRecord": case,
        "facts": extraction.facts,
        "provenance": extraction.provenance,
        "checks": checks,
        "retrieval": retrieval,
        "evidence": evidence,
        "contradictions": contradictions,
        "missing": missing,
        "riskFactors": risk_factors,
        "riskScore": risk_score,
        "riskLevel": risk_level,
        "confidence": confidence,
        "decision": decision,
        "conditions": conditions,
        "rationale": rationale,
        "summary": summary,
        "headline": DECISION_HEADLINE[decision],
        "agentFindings": agent_findings,
        "verification": verification,
        "recommendation": recommendation,
    }
