import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import create_app  # noqa: E402

BASE_CONFIG = {
    'TESTING': True,
    'SECRET_KEY': 'test-only-key',
    'SQLALCHEMY_DATABASE_URI': 'sqlite:///:memory:',
}


@pytest.fixture
def app():
    return create_app({**BASE_CONFIG, 'WTF_CSRF_ENABLED': False})


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def user(client):
    """A client that is registered and logged in."""
    client.post('/register', data={'username': 'sam', 'email': 'sam@example.com', 'password': 'pw-for-tests'})
    return client


@pytest.fixture
def csrf_client():
    return create_app({**BASE_CONFIG, 'WTF_CSRF_ENABLED': True}).test_client()
