import base64
import hashlib
import hmac
import json
import time

import pytest
from fastapi.testclient import TestClient

from app import create_app

SECRET = 'test-bridge-secret-32-bytes-long-value'


@pytest.fixture
def bridge_app(tmp_path, monkeypatch):
    monkeypatch.setenv('APP_BASE_URL', 'http://127.0.0.1:7860')
    monkeypatch.setenv('SILS_BRIDGE_SECRET', SECRET)
    for key in ('OAUTH_CLIENT_ID', 'OAUTH_CLIENT_SECRET', 'DATABASE_URL', 'LOCAL_ADMIN_EMAIL', 'LOCAL_ADMIN_PASSWORD'):
        monkeypatch.delenv(key, raising=False)
    return create_app(tmp_path)


def bridge_headers(uid='usr_admin_1', name='Shen', roles=('admin',), exp=None, secret=SECRET):
    payload = {
        'uid': uid,
        'email': f'{uid}@example.com',
        'name': name,
        'roles': list(roles),
        'exp': exp if exp is not None else int(time.time()) + 120,
    }
    raw = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip('=')
    sig = hmac.new(secret.encode(), raw.encode(), hashlib.sha256).hexdigest()
    return {'x-mymaic-user': raw, 'x-mymaic-sig': sig}


def test_valid_bridge_maps_admin_role_and_session(bridge_app):
    c = TestClient(bridge_app, base_url='http://127.0.0.1:7860', client=('127.0.0.1', 43210))
    c.headers.update(bridge_headers())
    r = c.get('/api/session')
    assert r.status_code == 200
    body = r.json()
    assert body['user'] is not None
    assert body['user']['name'] == 'Shen'
    assert body['user']['moderator'] is True
    assert c.get('/admin').status_code == 200
    assert c.get('/api/admin/leads').status_code == 200


def test_valid_bridge_non_admin_is_reader(bridge_app):
    c = TestClient(bridge_app, base_url='http://127.0.0.1:7860', client=('127.0.0.1', 43211))
    c.headers.update(bridge_headers(uid='usr_reader_1', name='Reader', roles=('teacher', 'student')))
    r = c.get('/api/session')
    assert r.status_code == 200
    assert r.json()['user']['moderator'] is False
    assert c.get('/api/admin/leads').status_code == 403


def test_bridge_rejects_bad_signature_expired_and_non_loopback(bridge_app):
    # TestClient default client host is not loopback -> must be ignored
    non_loop = TestClient(bridge_app, base_url='http://127.0.0.1:7860')
    assert non_loop.get('/api/session', headers=bridge_headers()).json()['user'] is None

    c = TestClient(bridge_app, base_url='http://127.0.0.1:7860', client=('127.0.0.1', 43212))
    bad = bridge_headers(secret='wrong-secret')
    assert c.get('/api/session', headers=bad).json()['user'] is None

    expired = bridge_headers(exp=int(time.time()) - 10)
    assert c.get('/api/session', headers=expired).json()['user'] is None

    # forged unsigned header
    raw = base64.urlsafe_b64encode(json.dumps({'uid': 'x', 'roles': ['admin'], 'exp': int(time.time()) + 100}).encode()).decode().rstrip('=')
    forged = {'x-mymaic-user': raw, 'x-mymaic-sig': '0' * 64}
    assert c.get('/api/session', headers=forged).json()['user'] is None


def test_bridge_disabled_without_secret(tmp_path, monkeypatch):
    monkeypatch.setenv('APP_BASE_URL', 'http://127.0.0.1:7860')
    monkeypatch.delenv('SILS_BRIDGE_SECRET', raising=False)
    monkeypatch.delenv('DATABASE_URL', raising=False)
    app = create_app(tmp_path)
    c = TestClient(app, base_url='http://127.0.0.1:7860', client=('127.0.0.1', 43213))
    assert c.get('/api/session', headers=bridge_headers()).json()['user'] is None
