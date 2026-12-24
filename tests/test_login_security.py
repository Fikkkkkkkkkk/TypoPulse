import re
from datetime import timedelta
from email.message import EmailMessage

import pytest

from app import create_app
from app.core import password_reset, throttle
from app.core.extensions import db
from app.core.models import Attempt
from conftest import BASE_CONFIG

GOOD = {'login_identifier': 'sam', 'password': 'pw-for-tests'}
BAD = {**GOOD, 'password': 'wrong'}


@pytest.fixture
def signed_out(user):
    user.post('/logout')
    user.get('/')  # Uses up the "logged out" message
    return user


def login(client, data, ip='10.0.0.1'):
    return client.post('/login', data=data, environ_overrides={'REMOTE_ADDR': ip})


def test_repeated_failures_are_blocked_for_a_while(app, signed_out):
    for name in ('sam', 'sam@example.com', 'sam', 'sam', 'sam'):  # Both names share one count
        assert login(signed_out, {**BAD, 'login_identifier': name}).status_code == 200
    blocked = login(signed_out, GOOD)
    assert blocked.status_code == 429
    assert 'try again in 15 minutes' in blocked.text
    # The owner can still log in from somewhere else
    assert login(app.test_client(), GOOD, ip='10.0.0.2').status_code == 302

    with app.app_context():
        for attempt in Attempt.query:
            attempt.created_at -= throttle.WINDOW + timedelta(seconds=1)
        db.session.commit()
    assert login(signed_out, GOOD).status_code == 302


def test_success_resets_the_count(signed_out):
    for _ in range(2):
        for _ in range(4):
            login(signed_out, BAD)
        assert login(signed_out, GOOD).status_code == 302
        signed_out.post('/logout')


def test_one_address_cannot_try_many_accounts(client):
    codes = [login(client, {**BAD, 'login_identifier': f'user{n}'}).status_code for n in range(21)]
    assert codes == [200] * 20 + [429]


@pytest.fixture
def outbox(app, monkeypatch):
    """Collect emails instead of sending them."""
    sent = []

    class InstantThread:
        def __init__(self, target, args, daemon):
            self.message = args[1]

        def start(self):
            sent.append(self.message)

    monkeypatch.setattr(password_reset, 'Thread', InstantThread)
    app.config.update(SITE_URL='https://typopulse.example', MAIL_HOST='mail.example', MAIL_FROM='hi@typopulse.example')
    return sent


def ask(client, email='sam@example.com', **kwargs):
    return client.post('/forgot-password', data={'email': email}, **kwargs)


def link_path(message: EmailMessage):
    return re.search(r'https://typopulse\.example(/reset-password/\S+)', message.get_content()).group(1)


def new_password(password, confirm=None):
    return {'password': password, 'confirm_password': confirm or password}


def test_reset_link_works_once(app, signed_out, outbox):
    # A faked address in the request must not end up in the email
    ask(signed_out, 'Sam@Example.com', headers={'Host': 'evil.example'})
    assert outbox[0]['To'] == 'sam@example.com'
    path = link_path(outbox[0])

    page = signed_out.get(path)
    assert page.headers['Referrer-Policy'] == 'same-origin'
    assert signed_out.post(path, data=new_password('short')).status_code == 200
    assert signed_out.post(path, data=new_password('brand-new-pw', 'different')).status_code == 200
    assert signed_out.post(path, data=new_password('brand-new-pw')).headers['Location'] == '/login'

    assert signed_out.post(path, data=new_password('another-pw')).headers['Location'] == '/forgot-password'
    login(signed_out, GOOD)
    assert signed_out.get('/dashboard').status_code == 302
    login(signed_out, {**GOOD, 'password': 'brand-new-pw'})
    assert signed_out.get('/dashboard').status_code == 200


def test_reset_lifts_the_login_block(signed_out, outbox):
    for _ in range(5):
        login(signed_out, BAD, ip='127.0.0.1')
    assert login(signed_out, GOOD, ip='127.0.0.1').status_code == 429
    ask(signed_out)
    signed_out.post(link_path(outbox[0]), data=new_password('brand-new-pw'))
    assert login(signed_out, {**GOOD, 'password': 'brand-new-pw'}, ip='127.0.0.1').status_code == 302


def test_unknown_email_gets_the_same_page(signed_out, outbox):
    known, unknown = ask(signed_out), ask(signed_out, 'nobody@example.com')
    assert known.text == unknown.text and known.status_code == unknown.status_code
    assert len(outbox) == 1


def test_reset_requests_are_limited(signed_out, outbox):
    assert [ask(signed_out).status_code for _ in range(4)] == [200, 200, 200, 429]
    assert len(outbox) == 3


def test_bad_and_expired_links_are_rejected(app, signed_out, outbox, monkeypatch):
    assert signed_out.get('/reset-password/nonsense').status_code == 302
    ask(signed_out)
    monkeypatch.setattr(password_reset, 'LINK_MINUTES', -1)
    assert signed_out.get(link_path(outbox[0])).status_code == 302


@pytest.mark.parametrize('missing', ['SITE_URL', 'MAIL_HOST'])
def test_link_is_never_logged_outside_development(app, signed_out, outbox, caplog, missing):
    app.debug = False
    app.config[missing] = None
    assert ask(signed_out).status_code == 200
    assert not outbox and missing in caplog.text and '/reset-password/' not in caplog.text


def test_changing_password_signs_out_other_devices(app, user):
    other = app.test_client()
    login(other, GOOD)
    user.post('/profile/password', data={'current_password': 'pw-for-tests', 'new_password': 'brand-new-pw', 'confirm_password': 'brand-new-pw'})
    assert user.get('/dashboard').status_code == 200
    assert other.get('/dashboard').status_code == 302


def test_real_address_is_used_behind_a_proxy():
    app = create_app({**BASE_CONFIG, 'WTF_CSRF_ENABLED': False, 'PROXY_COUNT': 1})
    client = app.test_client()
    client.post('/login', data=BAD, headers={'X-Forwarded-For': '1.2.3.4, 5.6.7.8'})
    with app.app_context():
        assert {a.key for a in Attempt.query} == {'login:5.6.7.8', 'login:5.6.7.8:sam'}
