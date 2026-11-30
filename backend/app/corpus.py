"""Bundled demonstration corpus.

`backend/app/data/*.json` is generated from the frontend corpus with
`npm run export:policies`, so the browser engine and this service read the same
policy instruments and the same seeded cases. Nothing here is a real statute.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

DATA_DIR = Path(__file__).resolve().parent / "data"


@lru_cache(maxsize=1)
def policy_pack() -> dict[str, Any]:
    with (DATA_DIR / "policies.json").open(encoding="utf-8") as fh:
        return json.load(fh)


@lru_cache(maxsize=1)
def policies_by_code() -> dict[str, dict[str, Any]]:
    return {policy["code"]: policy for policy in policy_pack()["policies"]}


@lru_cache(maxsize=1)
def case_type_meta() -> dict[str, dict[str, Any]]:
    return policy_pack()["caseTypeMeta"]


def policies_for_case(codes: list[str]) -> list[dict[str, Any]]:
    known = policies_by_code()
    ordered = [known[code] for code in codes if code in known]
    if ordered:
        return ordered
    return list(known.values())


@lru_cache(maxsize=1)
def sample_pack() -> dict[str, Any]:
    with (DATA_DIR / "sample-cases.json").open(encoding="utf-8") as fh:
        return json.load(fh)


def sample_cases() -> list[dict[str, Any]]:
    return sample_pack()["cases"]


def officers() -> dict[str, Any]:
    return sample_pack()["officers"]


def default_officer() -> dict[str, Any]:
    return officers()["primary"]
