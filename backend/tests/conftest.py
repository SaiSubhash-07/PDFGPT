import os
import sys
from pathlib import Path
import tempfile
import shutil

import pytest
from fastapi.testclient import TestClient

# Point backend to an isolated temporary test directory BEFORE importing app modules
TEST_ROOT = Path(tempfile.mkdtemp(prefix="workshopnotes_test_"))
os.environ["DATA_DIR"] = str(TEST_ROOT / "data")
os.environ["DATABASE_URL"] = f"sqlite:///{(TEST_ROOT / 'data' / 'test.db').as_posix()}"
os.environ["UPLOAD_DIR"] = str(TEST_ROOT / "data" / "uploads")
os.environ["FAISS_DIR"] = str(TEST_ROOT / "data" / "faiss")
os.environ["CHROMA_DIR"] = str(TEST_ROOT / "data" / "chroma")
os.environ["BACKUP_DIR"] = str(TEST_ROOT / "data" / "backups")
os.environ["JWT_SECRET_KEY"] = "test-secret-key-at-least-32-characters-long"
os.environ["GROQ_API_KEY"] = ""  # Deterministic offline tests; live Groq tested separately when key provided

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402
from app.db.migrations import run_migrations  # noqa: E402


@pytest.fixture(scope="session")
def client():
    run_migrations()
    with TestClient(app) as c:
        yield c
    shutil.rmtree(TEST_ROOT, ignore_errors=True)
