"""Pytest bootstrap: isolate every run in a throwaway SQLite database."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

TEST_DB = Path(tempfile.gettempdir()) / "agentgrid_test.db"
TEST_DB.unlink(missing_ok=True)

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
os.environ["JWT_SECRET"] = "agentgrid-test-secret-with-enough-entropy-32b"
os.environ["AGENTGRID_MODE"] = "simulation"
os.environ["AGENTGRID_SEED"] = "true"
