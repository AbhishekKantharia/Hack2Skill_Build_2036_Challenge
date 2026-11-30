"""Authentication endpoints (demo identity only)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from app.config import settings
from app.schemas import Officer, TokenRequest, TokenResponse
from app.security import create_access_token, get_current_officer, officer_for_role

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/token", response_model=TokenResponse, summary="Mint a demo session token")
def issue_token(request: TokenRequest) -> TokenResponse:
    """Issue a JWT for one of the four demo roles.

    The client chooses the role, which is only acceptable because this service
    is running in simulation mode against fictional cases. In production this
    endpoint does not exist: the API verifies an OIDC access token and maps
    identity-provider group claims to these same roles.
    """
    if not settings.is_simulation:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Demo token issuance is disabled because AGENTGRID_MODE is not 'simulation'. "
                "Configure OIDC validation and issue tokens from the identity provider."
            ),
        )
    officer = officer_for_role(request.role)
    token, expires_in = create_access_token(officer)
    return TokenResponse(
        access_token=token,
        expires_in=expires_in,
        mode=settings.mode,
        officer=Officer(**officer),
    )


@router.get("/me", response_model=Officer, summary="Resolve the current officer")
def me(officer: dict = Depends(get_current_officer)) -> Officer:
    return Officer(**officer)
