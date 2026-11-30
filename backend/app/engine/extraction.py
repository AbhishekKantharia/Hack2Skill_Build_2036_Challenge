"""Deterministic fact extraction, ported from `src/lib/extraction.ts`.

Only explicit ``Label: Value`` pairs become structured facts. Prose that is not
labelled is never turned into a fact, and an unreadable document is reported as
an evidence gap rather than guessed at. The alias lexicon is generated from the
frontend source so the two engines cannot drift.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
with (DATA_DIR / "lexicon.json").open(encoding="utf-8") as _fh:
    LEXICON: dict[str, Any] = json.load(_fh)

ALIASES: dict[str, str] = LEXICON["aliases"]
LABELS: dict[str, str] = LEXICON["labels"]
DATE_KEYS = set(LEXICON["dateKeys"])
BOOLEAN_KEYS = set(LEXICON["booleanKeys"])
NUMERIC_KEYS = set(LEXICON["numericKeys"])
CONTRADICTION_KEYS = set(LEXICON["contradictionKeys"])
CONSERVATIVE_HIGH = set(LEXICON["conservativeHigh"])
CONSERVATIVE_LOW = set(LEXICON["conservativeLow"])

LINE_RE = re.compile(r"^\s*(?:[-•*]\s*)?([A-Za-z][A-Za-z0-9 ()/%.#&_-]{1,60}?)\s*:\s*(.+?)\s*$")
MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()
CANONICAL_TOKENS = {
    "pvt": "private",
    "ltd": "limited",
    "llp": "limitedliabilitypartnership",
    "no": "number",
    "#": "number",
    "rd": "road",
    "st": "street",
    "m": "metre",
    "mtr": "metre",
}
STOP_TOKENS = {"the", "and", "of", "at", "in"}
MATERIAL_CONTRADICTIONS = {
    "applicant_name",
    "premises_address",
    "gst_address",
    "annual_income",
    "annual_turnover",
    "bod",
    "cod",
    "consent_expiry",
}
TRUTHY = re.compile(r"^(yes|y|true|valid|active|verified|present|paid|clear)$")
ABSENT = re.compile(r"^(no record|not found|none)$")
FALSY = re.compile(r"^(no|n|false|invalid|expired|absent|unpaid|missing|not verified|pending)$")


class ExtractionError(ValueError):
    """Raised when an input document cannot be interpreted safely."""


def key_label(key: str) -> str:
    if key in LABELS:
        return LABELS[key]
    return re.sub(r"\b\w", lambda m: m.group(0).upper(), key.replace("_", " "))


def normalize_label(label: str) -> str:
    cleaned = re.sub(r"\(.*?\)", " ", label.lower())
    cleaned = re.sub(r"[^a-z0-9% /]+", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def parse_date(raw: str) -> str | None:
    value = raw.strip()
    match = re.search(r"\b(\d{4})-(\d{2})-(\d{2})\b", value)
    if match:
        return f"{match.group(1)}-{match.group(2)}-{match.group(3)}"
    match = re.search(r"\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b", value)
    if match:
        return f"{match.group(3)}-{match.group(2).zfill(2)}-{match.group(1).zfill(2)}"
    match = re.search(r"\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\b", value)
    if match:
        month = next((i for i, name in enumerate(MONTHS) if match.group(2).lower().startswith(name)), -1)
        if month >= 0:
            return f"{match.group(3)}-{str(month + 1).zfill(2)}-{match.group(1).zfill(2)}"
    match = re.search(r"\b([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})\b", value)
    if match:
        month = next((i for i, name in enumerate(MONTHS) if match.group(1).lower().startswith(name)), -1)
        if month >= 0:
            return f"{match.group(3)}-{str(month + 1).zfill(2)}-{match.group(2).zfill(2)}"
    return None


def parse_value(key: str, raw: str) -> Any:
    cleaned = raw.strip().strip("\"'").strip()
    if key in DATE_KEYS:
        parsed = parse_date(cleaned)
        if parsed:
            return parsed
    if key in BOOLEAN_KEYS:
        lowered = cleaned.lower()
        if TRUTHY.match(lowered):
            return True
        if ABSENT.match(lowered) or FALSY.match(lowered):
            return False
        return cleaned
    if key in NUMERIC_KEYS:
        match = re.search(r"-?\d+(?:\.\d+)?", cleaned.replace(",", ""))
        if match:
            number = float(match.group(0))
            return int(number) if number.is_integer() else number
    return cleaned


def _canonical(token: str) -> str:
    return CANONICAL_TOKENS.get(token, token)


def tokens(value: str) -> list[str]:
    raw = re.sub(r"[^a-z0-9]+", " ", value.lower()).split()
    return [t for t in (_canonical(x) for x in raw) if len(t) > 1 and t not in STOP_TOKENS]


def overlap(a: str, b: str) -> float:
    ta, tb = set(tokens(a)), set(tokens(b))
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / max(len(ta), len(tb))


def values_equivalent(key: str, a: Any, b: Any) -> bool:
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool) and not isinstance(b, bool):
        return abs(a - b) < 0.001
    if isinstance(a, bool) or isinstance(b, bool):
        return str(a).lower() == str(b).lower()
    sa, sb = str(a).strip(), str(b).strip()
    if key == "applicant_name":
        return overlap(sa, sb) >= 0.6
    if "address" in key:
        return overlap(sa, sb) >= 0.5
    if key in DATE_KEYS:
        return sa == sb
    if key in NUMERIC_KEYS:
        ma = re.search(r"-?\d+(?:\.\d+)?", sa.replace(",", ""))
        mb = re.search(r"-?\d+(?:\.\d+)?", sb.replace(",", ""))
        if ma and mb:
            return abs(float(ma.group(0)) - float(mb.group(0))) < 0.001
    return sa.lower() == sb.lower() or overlap(sa, sb) >= 0.9


@dataclass
class Occurrence:
    key: str
    value: Any
    raw: str
    source: str
    document_id: str | None
    document_name: str
    quote: str | None
    location: str
    order: int


@dataclass
class ExtractionResult:
    facts: dict[str, Any] = field(default_factory=dict)
    provenance: dict[str, dict[str, Any]] = field(default_factory=dict)
    contradictions: list[dict[str, Any]] = field(default_factory=list)
    occurrences: list[Occurrence] = field(default_factory=list)
    extracted_fields: int = 0
    parsed_docs: int = 0
    unreadable_docs: int = 0


def _parse_iso(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def business_days_between(start: str, end: str) -> int:
    begin, finish = _parse_iso(start), _parse_iso(end)
    count = 0
    cursor = begin
    while cursor < finish and count < 400:
        if cursor.weekday() < 5:
            count += 1
        cursor += timedelta(days=1)
    return count


def _document_pages(doc: dict[str, Any]) -> list[str]:
    pages = doc.get("pagesText") or []
    return pages or [doc.get("text", "")]


def _contradiction_detail(key: str, label: str) -> str:
    if key in {"bod", "cod"}:
        return (
            f"Two monitoring records report different {label} values. Under AG-ENV-009 §4.2 the higher "
            "concentration is used until a fresh sample is analysed."
        )
    if "address" in key:
        return (
            "The addresses on two submitted records point to different localities. The evidence must be "
            "reconciled before an unconditional decision."
        )
    if key == "applicant_name":
        return (
            "The applicant name differs across submitted records after normalisation, which is a material "
            "identity discrepancy under AG-DOC-003 §3.1."
        )
    return (
        "Two submitted records report different values for this field. The discrepancy is recorded and the "
        "conservative value is used for the determination."
    )


def extract_case_facts(case: dict[str, Any], now: datetime | None = None) -> ExtractionResult:
    now = now or datetime.now(timezone.utc)
    occurrences: list[Occurrence] = []

    for key, value in (case.get("declaredFacts") or {}).items():
        if value is None or value == "":
            continue
        occurrences.append(
            Occurrence(
                key=key,
                value=value,
                raw=str(value),
                source="declared",
                document_id=None,
                document_name="Applicant declaration (intake form)",
                quote=None,
                location="Intake form",
                order=len(occurrences),
            )
        )

    parsed_docs = 0
    unreadable_docs = 0
    for doc in case.get("documents") or []:
        if doc.get("parseStatus", "parsed") != "parsed" or not (doc.get("text") or "").strip():
            unreadable_docs += 1
            continue
        parsed_docs += 1
        seen: set[str] = set()
        for page_index, page_text in enumerate(_document_pages(doc)):
            for line in re.split(r"\r?\n", page_text):
                match = LINE_RE.match(line)
                if not match:
                    continue
                key = ALIASES.get(normalize_label(match.group(1)))
                value_raw = match.group(2).strip()
                if not key or not value_raw or key in seen:
                    continue
                seen.add(key)
                occurrences.append(
                    Occurrence(
                        key=key,
                        value=parse_value(key, value_raw),
                        raw=value_raw,
                        source="document",
                        document_id=doc.get("id"),
                        document_name=doc.get("name", "document"),
                        quote=line.strip(),
                        location=f"p. {page_index + 1}" if int(doc.get("pageCount") or 1) > 1 else "p. 1",
                        order=len(occurrences),
                    )
                )

    keys_present = {occ.key for occ in occurrences}
    if case.get("type") == "grievance" and "sla_days_elapsed" not in keys_present:
        elapsed = business_days_between(case.get("submittedAt") or now.isoformat(), now.isoformat())
        occurrences.append(
            Occurrence(
                key="sla_days_elapsed",
                value=elapsed,
                raw=str(elapsed),
                source="system",
                document_id=None,
                document_name="SLA clock (system calculation)",
                quote=None,
                location="System",
                order=len(occurrences),
            )
        )

    if "turnover_crore" not in keys_present:
        turnover = next((o for o in occurrences if o.key == "annual_turnover" and isinstance(o.value, (int, float))), None)
        if turnover is not None:
            occurrences.append(
                Occurrence(
                    key="turnover_crore",
                    value=round(turnover.value / 1e7, 2),
                    raw=f"{turnover.value / 1e7:.2f} Cr",
                    source="system",
                    document_id=None,
                    document_name="Derived from declared annual turnover",
                    quote=turnover.quote,
                    location=turnover.location,
                    order=len(occurrences),
                )
            )

    grouped: dict[str, list[Occurrence]] = {}
    for occ in occurrences:
        grouped.setdefault(occ.key, []).append(occ)

    result = ExtractionResult(parsed_docs=parsed_docs, unreadable_docs=unreadable_docs)
    for key, items in grouped.items():
        doc_items = [i for i in items if i.source == "document"]
        numeric = [i for i in items if isinstance(i.value, (int, float)) and not isinstance(i.value, bool)]
        if key in CONSERVATIVE_HIGH and numeric:
            selected = numeric[0]
            for item in numeric[1:]:
                if item.value > selected.value:
                    selected = item
        elif key in CONSERVATIVE_LOW and numeric:
            selected = numeric[0]
            for item in numeric[1:]:
                if item.value < selected.value:
                    selected = item
        else:
            selected = doc_items[0] if doc_items else items[0]

        result.facts[key] = selected.value
        result.provenance[key] = {
            "key": key,
            "value": selected.value,
            "raw": selected.raw,
            "source": selected.source,
            "documentId": selected.document_id,
            "documentName": selected.document_name,
            "quote": selected.quote,
            "location": selected.location,
        }

        if key not in CONTRADICTION_KEYS:
            continue
        distinct: list[Occurrence] = []
        for item in items:
            if not any(values_equivalent(key, d.value, item.value) for d in distinct):
                distinct.append(item)
        if len(distinct) < 2:
            continue
        base = distinct[0]
        for index, other in enumerate(distinct[1:]):
            label = key_label(key)
            result.contradictions.append(
                {
                    "id": f"con_{key}_{index}",
                    "field": key,
                    "label": label,
                    "detail": _contradiction_detail(key, label),
                    "severity": "material" if key in MATERIAL_CONTRADICTIONS else "minor",
                    "sources": [
                        {
                            "documentId": occ.document_id,
                            "name": occ.document_name,
                            "quote": occ.quote,
                            "location": occ.location,
                        }
                        for occ in (base, other)
                    ],
                    "valueA": str(base.value),
                    "valueB": str(other.value),
                }
            )

    result.occurrences = occurrences
    result.extracted_fields = len(result.facts)
    return result
