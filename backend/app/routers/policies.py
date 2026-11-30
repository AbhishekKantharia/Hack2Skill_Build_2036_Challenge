"""Policy corpus endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.corpus import policies_by_code, policy_pack
from app.security import READ_ROLES, require_roles

router = APIRouter(prefix="/policies", tags=["policies"])

Reader = Depends(require_roles(*READ_ROLES))


@router.get("", summary="List the bundled policy instruments")
def list_policies(_: dict = Reader) -> dict:
    return {
        "mode": "simulation",
        "disclaimer": "Demonstration instruments written for AgentGrid. No real statute is quoted or implied.",
        "instruments": [
            {
                "code": policy["code"],
                "title": policy["title"],
                "authority": policy["authority"],
                "version": policy["version"],
                "effectiveFrom": policy["effectiveFrom"],
                "caseTypes": policy["caseTypes"],
                "summary": policy["summary"],
                "sections": len(policy["sections"]),
                "rules": len(policy["rules"]),
            }
            for policy in policy_pack()["policies"]
        ],
    }


@router.get("/{code}", summary="Read one instrument with its sections and rules")
def get_policy(code: str, _: dict = Reader) -> dict:
    policy = policies_by_code().get(code)
    if policy is None:
        raise HTTPException(status_code=404, detail=f"No policy instrument with code {code}.")
    return policy
