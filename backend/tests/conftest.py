import os
import tempfile

# Point the app at a throwaway database before it is imported.
_db_file = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["DATABASE_URL"] = f"sqlite:///{_db_file.name}"
os.environ["LOG_FILE"] = ""  # tests never write to backend/logs/
os.environ["UPLOAD_DIR"] = tempfile.mkdtemp()  # tests never write to backend/uploads/

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture
def client():
    """A client with an empty database for each test."""
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with TestClient(app) as c:
        yield c
