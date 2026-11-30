"""Authentication, authorisation and PII redaction.

The demo token endpoint mints a short-lived JWT for a chosen role so reviewers
can exercise the permission matrix. That endpoint is disabled outside
simulation mode: a real deployment must verify an OIDC token from the identity
provider instead of trusting a client-supplied role, and the code path below is
annotated accordingly.
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import settings
from app.corpus import default_officer

ROLE_LABELS = {
    "intake_officer": "Intake Officer",
    "reviewing_officer": "Reviewing Officer",
    "supervisor": "Supervisor",
    "auditor": "Auditor",
}

ROLE_TITLES = {
    "intake_officer": "Intake Officer",
    "reviewing_officer": "Senior Reviewing Officer",
    "supervisor": "Casework Supervisor",
    "auditor": "Audit Officer",
}

DECISION_ROLES = {"reviewing_officer", "supervisor"}
READ_ROLES = {"intake_officer", "reviewing_officer", "supervisor", "auditor"}

bearer = HTTPBearer(auto_error=False, description="JWT issued by POST /api/auth/token")


def officer_for_role(role: str) -> dict[str, Any]:
    base = dict(default_officer())
    base["role"] = role
    base["title"] = ROLE_TITLES.get(role, base["title"])
    return base


def create_access_token(officer: dict[str, Any]) -> tuple[str, int]:
    expires_in = settings.jwt_expire_minutes * 60
    now = datetime.now(timezone.utc)
    payload = {
        "sub": officer["id"],
        "role": officer["role"],
        "name": officer["name"],
        "title": officer["title"],
        "department": officer["department"],
        "email": officer["email"],
        "mode": settings.mode,
        "iss": "agentgrid-api",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=expires_in)).timestamp()),
        "jti": uuid.uuid4().hex,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm), expires_in


def _unauthorised(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_officer(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> dict[str, Any]:
    if credentials is None:
        raise _unauthorised("A bearer token is required.")
    try:
        claims = jwt.decode(
            credentials.credentials,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
            issuer="agentgrid-api",
        )
    except jwt.ExpiredSignatureError as exc:
        raise _unauthorised("Token has expired. Request a new one.") from exc
    except jwt.InvalidTokenError as exc:
        raise _unauthorised("Token could not be verified.") from exc

    role = claims.get("role")
    if role not in ROLE_LABELS:
        raise _unauthorised("Token carries an unknown role.")
    return {
        "id": claims["sub"],
        "role": role,
        "name": claims.get("name", ""),
        "title": claims.get("title", ""),
        "department": claims.get("department", ""),
        "email": claims.get("email", ""),
    }


def require_roles(*roles: str) -> Callable[..., dict[str, Any]]:
    allowed = set(roles)

    def dependency(officer: dict[str, Any] = Depends(get_current_officer)) -> dict[str, Any]:
        if officer["role"] not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f'The {ROLE_LABELS.get(officer["role"], officer["role"])} role cannot perform this action. '
                    f'Required: {", ".join(sorted(ROLE_LABELS[r] for r in allowed))}.'
                ),
            )
        return officer

    return dependency


def require_decision_authority(officer: dict[str, Any] = Depends(get_current_officer)) -> dict[str, Any]:
    if officer["role"] not in DECISION_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f'The {ROLE_LABELS.get(officer["role"], officer["role"])} role cannot sign a decision. '
                "Reviewing Officer or Supervisor authority is required."
            ),
        )
    return officer


PAN_RE = re.compile(r"\b[A-Z]{5}[0-9]{4}[A-Z]\b")
AADHAAR_RE = re.compile(r"\b[0-9]{4}\s?[0-9]{4}\s?[0-9]{4}\b")
EMAIL_RE = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.]+\b")
PHONE_RE = re.compile(r"(?<!\d)(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)")
ACCOUNT_RE = re.compile(r"\bACC[- ]?\d{6,}\b", re.IGNORECASE)
GSTIN_RE = re.compile(r"\b\d{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}\b")


def redact_pii(text: str) -> str:
    """Mask direct identifiers. Mirrors the browser implementation."""
    if not text:
        return text
    cleaned = GSTIN_RE.sub(lambda m: f"{'•' * 12}{m.group(0)[-3:]}", text)
    cleaned = PAN_RE.sub(lambda m: f'{m.group(0)[:2]}{"•" * 6}{m.group(0)[-1]}', cleaned)
    cleaned = AADHAAR_RE.sub("•••• •••• ••••", cleaned)
    cleaned = EMAIL_RE.sub("•••••@•••••", cleaned)
    cleaned = PHONE_RE.sub("+91 ••••• •••••", cleaned)
    return ACCOUNT_RE.sub("ACC-••••••", cleaned)


def redact_case(payload: dict[str, Any]) -> dict[str, Any]:
    """Return a redacted copy of a case payload for privacy-mode reads."""
    clone = {**payload}
    applicant = dict(clone.get("applicant") or {})
    applicant["contact"] = redact_pii(applicant.get("contact", ""))
    clone["applicant"] = applicant
    clone["documents"] = [
        {**doc, "text": redact_pii(doc.get("text", "")), "pagesText": [redact_pii(p) for p in doc.get("pagesText", [])]}
        for doc in clone.get("documents") or []
    ]
    return clone
