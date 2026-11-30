"""AgentGrid FastAPI reference service.

The browser application is the primary demo and works with no backend. This
service exposes the same domain model over HTTP with server-side RBAC, a
hash-chained audit trail and the same deterministic rules engine.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.audit import verify_chain
from app.config import settings
from app.corpus import policies_by_code, sample_cases
from app.db import SessionLocal, get_db, init_db
from app.models import AuditRow, CaseRow
from app.routers import analytics, audit, auth, cases, decisions, policies
from app.seed import seed_database

logger = logging.getLogger("agentgrid")


def bootstrap() -> None:
    init_db()
    if not settings.seed_demo_data:
        return
    with SessionLocal() as db:
        seeded = seed_database(db)
        db.commit()
        if seeded:
            logger.info("Seeded %s demonstration cases", seeded)


@asynccontextmanager
async def lifespan(_: FastAPI):
    bootstrap()
    yield


app = FastAPI(
    title="AgentGrid API",
    version=settings.version,
    description=(
        "Reference service for the AgentGrid decision-intelligence demo. Deterministic rules, "
        "lexical policy retrieval, hash-chained audit and role-based access. No language model is called."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(policies.router, prefix="/api")
app.include_router(cases.router, prefix="/api")
app.include_router(decisions.router, prefix="/api")
app.include_router(audit.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")


if settings.otel_enabled:  # pragma: no cover - optional dependency
    try:
        from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor

        FastAPIInstrumentor.instrument_app(app)
        logger.info("OpenTelemetry instrumentation enabled")
    except ImportError:
        logger.warning("OTEL_ENABLED is set but opentelemetry-instrumentation-fastapi is not installed")


@app.get("/", tags=["meta"], summary="Service banner")
def root() -> dict:
    return {
        "service": settings.app_name,
        "version": settings.version,
        "mode": settings.mode,
        "docs": "/docs",
        "api": "/api/health",
        "message": "AI does the investigation. Humans own the decision. Every recommendation has evidence.",
    }


@app.get("/api/health", tags=["meta"], summary="Health and mode disclosure")
def health(db: Session = Depends(get_db)) -> dict:
    database_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:  # pragma: no cover - defensive
        database_ok = False
    return {
        "status": "ok" if database_ok else "degraded",
        "version": settings.version,
        "mode": settings.mode,
        "database": "connected" if database_ok else "unavailable",
        "seedData": settings.seed_demo_data,
        "policyInstruments": len(policies_by_code()),
        "sampleCases": len(sample_cases()),
        "disclosure": (
            "Simulation mode: recommendations are produced by a deterministic rules engine. "
            "No hosted language model is invoked and no simulated agent is represented as a live model."
        ),
    }


@app.get("/api/meta/bootstrap", tags=["meta"], summary="Counts used by the UI shell")
def bootstrap_meta(db: Session = Depends(get_db)) -> dict:
    cases_total = db.execute(select(CaseRow)).scalars().all()
    audit_total = db.execute(select(AuditRow)).scalars().all()
    return {
        "cases": len(cases_total),
        "auditEntries": len(audit_total),
        "chain": verify_chain(db),
        "roles": ["intake_officer", "reviewing_officer", "supervisor", "auditor"],
    }
