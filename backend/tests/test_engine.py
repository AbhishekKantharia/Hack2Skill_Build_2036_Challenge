"""Engine parity tests.

The expected values below were produced by the browser engine in
`src/lib/analysis.ts` (see `npm run parity`). They are asserted here so the
server cannot silently drift from the interface it backs.
"""

from __future__ import annotations

from app.corpus import sample_cases
from app.engine.analysis import analyze_case
from app.engine.rules import evaluate_rule, format_fact, round_half_up
from app.engine.extraction import extract_case_facts, parse_date, parse_value
from app.security import redact_pii

EXPECTED = {
    "AG-2026-0142": ("approve_with_conditions", 55, "high", 0.86, 11),
    "AG-2026-0141": ("approve", 12, "low", 0.97, 10),
    "AG-2026-0139": ("escalate", 98, "critical", 0.86, 6),
    "AG-2026-0137": ("approve", 8, "low", 0.97, 5),
    "AG-2026-0135": ("request_information", 51, "high", 0.86, 10),
    "AG-2026-0133": ("approve", 12, "low", 0.97, 5),
    "AG-2026-0131": ("reject", 52, "high", 0.97, 6),
    "AG-2026-0145": ("approve", 14, "low", 0.97, 11),
    "AG-2026-0144": ("request_information", 23, "low", 0.72, 5),
}


def test_all_sample_cases_match_browser_engine() -> None:
    for case in sample_cases():
        recommendation = analyze_case(case)["recommendation"]
        decision, risk, level, confidence, evidence = EXPECTED[case["ref"]]
        assert recommendation["decision"] == decision, case["ref"]
        assert recommendation["riskScore"] == risk, case["ref"]
        assert recommendation["riskLevel"] == level, case["ref"]
        assert recommendation["confidence"] == confidence, case["ref"]
        assert len(recommendation["evidence"]) == evidence, case["ref"]
        assert recommendation["mode"] == "simulation"
        assert recommendation["engine"] == "agentgrid-deterministic-rules-v1"


def test_every_citation_is_verbatim_from_the_corpus() -> None:
    from app.corpus import policies_by_code

    corpus = policies_by_code()
    for case in sample_cases():
        recommendation = analyze_case(case)["recommendation"]
        for ref in recommendation["policyRefs"]:
            section = next(s for s in corpus[ref["code"]]["sections"] if s["id"] == ref["sectionId"])
            assert ref["excerpt"] == section["text"]
        for item in recommendation["evidence"]:
            if item["quote"] and item["kind"] == "document":
                document = next(d for d in case["documents"] if d["id"] == item["sourceId"])
                assert item["quote"] in document["text"]


def test_decision_precedence_rules() -> None:
    facts = {"blacklisted": True}
    assert evaluate_rule({"factKey": "blacklisted", "op": "eq", "value": True, "severity": "blocking"}, facts) == "pass"
    assert evaluate_rule({"factKey": "blacklisted", "op": "eq", "value": False, "severity": "blocking"}, facts) == "fail"
    assert evaluate_rule({"factKey": "missing", "op": "eq", "value": True}, facts) == "unknown"
    assert evaluate_rule({"factKey": "turnover_crore", "op": "gte", "value": 5}, {"turnover_crore": 8.4}) == "pass"
    assert evaluate_rule({"factKey": "fire_noc_expiry", "op": "valid_after", "value": None}, {"fire_noc_expiry": "2020-01-01"}) == "fail"


def test_extraction_is_deterministic_and_label_driven() -> None:
    case = next(c for c in sample_cases() if c["ref"] == "AG-2026-0142")
    extraction = extract_case_facts(case)
    assert extraction.facts["fire_noc_expiry"] == "2025-11-30"
    assert extraction.provenance["fire_noc_expiry"]["source"] in {"document", "declared"}
    assert extraction.provenance["fire_noc_expiry"]["quote"]
    assert extraction.parsed_docs == len(case["documents"])


def test_value_parsing() -> None:
    assert parse_date("31 Oct 2026") == "2026-10-31"
    assert parse_date("2026-09-30") == "2026-09-30"
    assert parse_value("fee_paid", "No") is False
    assert parse_value("premises_area_sqft", "1,450 sq ft") == 1450
    assert parse_value("zoning_class", "Commercial") == "Commercial"
    assert round_half_up(8.5) == 9
    assert format_fact("fee_paid", True) == "Yes"


def test_pii_redaction_masks_identifiers() -> None:
    redacted = redact_pii(
        "Aadhaar 4821 7734 9012, PAN ABCDE1234F, phone +91 98450 11223, email meera.k@example.com, account ACC-123456789."
    )
    assert "9012" not in redacted
    assert "ABCDE1234F" not in redacted
    assert "98450" not in redacted
    assert "meera.k@example.com" not in redacted
    assert "123456789" not in redacted
