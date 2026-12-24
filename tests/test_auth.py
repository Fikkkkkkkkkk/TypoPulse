import io
import re

import pytest

from app import create_app

LOGIN = {'login_identifier': 'sam', 'password': 'pw-for-tests'}


def test_register_logs_in(user):
    assert user.get('/dashboard').status_code == 200


def test_login_and_logout(user):
    user.post('/logout')
    assert user.get('/dashboard').status_code == 302
    user.post('/login', data={**LOGIN, 'password': 'wrong'})
    assert user.get('/dashboard').status_code == 302
    user.post('/login', data=LOGIN)
    assert user.get('/dashboard').status_code == 200


def test_logout_needs_post(user):
    assert user.get('/logout').status_code == 405
    assert user.get('/dashboard').status_code == 200


@pytest.mark.parametrize('target', [
    'https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', 'javascript:alert(1)', 'dashboard',
])
def test_login_ignores_external_next(user, target):
    user.post('/logout')
    response = user.post('/login', query_string={'next': target}, data=LOGIN)
    assert response.headers['Location'] == '/'


def test_login_follows_local_next(user):
    user.post('/logout')
    assert '/login?next=/dashboard"' in user.get('/login?next=/dashboard').text
    response = user.post('/login?next=/dashboard', data=LOGIN)
    assert response.headers['Location'] == '/dashboard'


def test_csrf_token_required(csrf_client):
    response = csrf_client.post('/api/test/save', json={})
    assert response.status_code == 400
    assert response.json['status'] == 'error'

    form = {'username': 'sam', 'email': 'sam@example.com', 'password': 'pw-for-tests'}
    csrf_client.post('/register', data=form)
    assert csrf_client.get('/dashboard').status_code == 302

    token = re.search(r'name="csrf_token" value="([^"]+)"', csrf_client.get('/register').text).group(1)
    csrf_client.post('/register', data={**form, 'csrf_token': token})
    assert csrf_client.get('/dashboard').status_code == 200

    # The same token works as a header, which is how the scripts send it
    assert csrf_client.post('/api/test/start', headers={'X-CSRFToken': token}).status_code == 200


def test_secret_key_is_required():
    with pytest.raises(RuntimeError, match='SECRET_KEY'):
        create_app({'SECRET_KEY': None, 'SQLALCHEMY_DATABASE_URI': 'sqlite:///:memory:'})


@pytest.mark.parametrize('change', [
    {'password': 'short'}, {'email': 'sam'}, {'email': 'sam@example'}, {'email': 'a b@example.com'},
    {'email': 'sam@example..com'}, {'email': 'a' * 120 + '@example.com'},
])
def test_register_checks_email_and_password(client, change):
    form = {'username': 'sam', 'email': 'sam@example.com', 'password': 'pw-for-tests', **change}
    client.post('/register', data=form)
    assert client.get('/dashboard').status_code == 302


def test_profile_checks_email_and_password(user):
    assert user.post('/profile/update', data={'email': 'nope'}).status_code == 400
    assert user.post('/profile/update', data={'email': 'new@example.co.uk'}).status_code == 200

    form = {'current_password': 'pw-for-tests', 'new_password': 'short', 'confirm_password': 'short'}
    assert user.post('/profile/password', data=form).status_code == 400
    form.update(new_password='longer-pw', confirm_password='longer-pw')
    assert user.post('/profile/password', data=form).status_code == 200


def test_avatar_upload_checks(app, user, tmp_path):
    app.root_path = str(tmp_path)  # Keep test pictures out of the project
    png = b'\x89PNG\r\n\x1a\n'

    def upload(data, name='me.png'):
        return user.post('/profile/avatar', data={'avatar': (io.BytesIO(data), name)})

    assert upload(b'<html>not a picture</html>').status_code == 400
    assert upload(png + b'0' * 2 * 1024 * 1024).status_code == 400
    assert upload(png + b'0' * 4 * 1024 * 1024).status_code == 413
    assert not list(tmp_path.rglob('*.*'))

    # The saved name follows the contents, not the name that was sent
    assert upload(png, 'me.html').json['filename'].endswith('.png')
    assert [p.read_bytes() for p in tmp_path.rglob('*.png')] == [png]
