"""Rule evaluation — the same operators the browser engine exposes."""

from __future__ import annotations

import math
import re
from datetime import date, datetime, timedelta, timezone
from typing import Any

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def is_date_like(value: Any) -> bool:
    return isinstance(value, str) and bool(DATE_RE.match(value))


def evaluate_rule(rule: dict[str, Any], facts: dict[str, Any], now: datetime | None = None) -> str:
    """Return ``pass``, ``fail`` or ``unknown``. Never guesses a value."""
    key = rule.get("factKey")
    raw = facts.get(key)
    if raw is None or raw == "":
        return "unknown"

    now = now or datetime.now(timezone.utc)
    today = now.date().isoformat()
    op = rule.get("op")
    target = rule.get("value")

    if op == "exists":
        return "pass" if str(raw).strip() else "fail"
    if op == "eq":
        if isinstance(target, bool):
            return "pass" if bool(raw) is target else "fail"
        return "pass" if str(raw).lower() == str(target).lower() else "fail"
    if op == "neq":
        if isinstance(target, bool):
            return "pass" if bool(raw) is not target else "fail"
        return "pass" if str(raw).lower() != str(target).lower() else "fail"
    if op in {"gt", "gte", "lt", "lte"}:
        numbers = raw if isinstance(raw, (int, float)) and not isinstance(raw, bool) else None
        if numbers is None:
            match = re.search(r"-?\d+(\.\d+)?", str(raw).replace(",", ""))
            numbers = float(match.group(0)) if match else None
        try:
            bound = float(target)
        except (TypeError, ValueError):
            return "unknown"
        if numbers is None:
            return "unknown"
        if op == "gt":
            return "pass" if numbers > bound else "fail"
        if op == "gte":
            return "pass" if numbers >= bound else "fail"
        if op == "lt":
            return "pass" if numbers < bound else "fail"
        return "pass" if numbers <= bound else "fail"
    if op == "valid_after":
        if not is_date_like(raw):
            return "unknown"
        return "pass" if str(raw) > today else "fail"
    if op == "within_days":
        if not is_date_like(raw):
            return "unknown"
        try:
            moment = datetime.fromisoformat(raw).replace(tzinfo=timezone.utc)
            days = int(target)
        except (TypeError, ValueError):
            return "unknown"
        window_end = now + timedelta(days=1)
        window_start = now - timedelta(days=days)
        return "pass" if window_start <= moment <= window_end else "fail"
    if op == "includes":
        if not isinstance(raw, list):
            return "unknown"
        return "pass" if str(target) in [str(item) for item in raw] else "fail"
    return "unknown"


def round_half_up(value: float) -> int:
    """Match JavaScript's Math.round (ties go up) rather than banker's rounding."""
    return int(math.floor(value + 0.5))


def risk_level_from(score: int) -> str:
    if score >= 75:
        return "critical"
    if score >= 50:
        return "high"
    if score >= 30:
        return "medium"
    return "low"


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def format_fact(key: str, value: Any) -> str:
    if value is None or value == "":
        return "not recorded"
    if isinstance(value, bool):
        return "Yes" if value else "No"
    if isinstance(value, (int, float)):
        if any(token in key for token in ("income", "turnover")) or key == "premises_area_sqft":
            return f"{value:,}"
        return f"{value:g}" if isinstance(value, float) else str(value)
    if is_date_like(value):
        try:
            return date.fromisoformat(value).strftime("%d %b %Y")
        except ValueError:
            return str(value)
    return str(value)


def pct(value: float) -> str:
    return f"{round(value * 100)}%"
