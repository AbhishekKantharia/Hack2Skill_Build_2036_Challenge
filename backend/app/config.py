"""Runtime configuration for the AgentGrid reference API.

Everything is environment driven so the same image runs as a local demo or as
a deployed service. Simulation remains the default: this repository never
represents a deterministic rule stage as a live language-model execution.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw)
    except ValueError:
        return default


def _env_list(name: str, default: list[str]) -> list[str]:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    return [item.strip() for item in raw.split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    app_name: str = "AgentGrid API"
    version: str = "1.0.0"
    mode: str = os.getenv("AGENTGRID_MODE", "simulation").strip().lower()
    database_url: str = os.getenv("DATABASE_URL", "sqlite:///./agentgrid.db")
    jwt_secret: str = os.getenv("JWT_SECRET", "agentgrid-demo-secret-change-me")
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = _env_int("JWT_EXPIRE_MINUTES", 60)
    cors_origins: list[str] = field(
        default_factory=lambda: _env_list("CORS_ORIGINS", ["http://localhost:5173", "http://localhost:4173"])
    )
    seed_demo_data: bool = _env_bool("AGENTGRID_SEED", True)
    otel_enabled: bool = _env_bool("OTEL_ENABLED", False)
    redaction_default: bool = _env_bool("AGENTGRID_REDACT", False)

    @property
    def is_simulation(self) -> bool:
        return self.mode == "simulation"


settings = Settings()
