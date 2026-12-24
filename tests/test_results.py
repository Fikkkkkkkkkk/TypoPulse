import re
import time
from datetime import datetime

import pytest

from app.core.extensions import db
from app.core.models import KeyDay, KeyStat, PracticeDay, TestResult as Result

GOOD = {'wpm': 60, 'accuracy': 97, 'duration': 30, 'mode': 'time_30'}


def today():
    return datetime.utcnow().date().isoformat()


def start(client, seconds_ago=30):
    client.post('/api/test/start')
    with client.session_transaction() as session:
        session['test_started_at'] = time.time() - seconds_ago


def test_guest_result_is_not_saved(client):
    assert client.post('/api/test/save', json=GOOD).json['status'] == 'guest_mode'


def test_valid_result_is_saved_once(app, user):
    start(user)
    assert user.post('/api/test/save', json=GOOD).json['status'] == 'success'
    assert user.post('/api/test/save', json=GOOD).status_code == 400
    with app.app_context():
        assert Result.query.count() == 1


@pytest.mark.parametrize('change', [
    {'wpm': 9999}, {'wpm': -1}, {'wpm': 'NaN'}, {'wpm': None}, {'accuracy': 101},
    {'duration': 0}, {'duration': 15}, {'duration': 'x'}, {'mode': 'hacked'}, {'mode': ['time_30']},
])
def test_bad_values_are_rejected(app, user, change):
    start(user)
    assert user.post('/api/test/save', json={**GOOD, **change}).status_code == 400
    with app.app_context():
        assert Result.query.count() == 0


def test_result_faster_than_the_clock_is_rejected(user):
    start(user, seconds_ago=5)
    assert user.post('/api/test/save', json=GOOD).status_code == 400


def test_result_without_a_started_test_is_rejected(user):
    assert user.post('/api/test/save', json=GOOD).status_code == 400


@pytest.mark.parametrize('body', ['[]', '"x"', 'null', 'not json'])
def test_malformed_bodies_are_rejected(user, body):
    for url in ('/api/test/save', '/api/keys'):
        assert user.post(url, data=body, content_type='application/json').status_code == 400


def test_dashboard_personal_bests(app, user):
    with app.app_context():
        for wpm, duration, mode in [(50, 30, 'time_30'), (71, 30, 'time_30'), (99, 30, 'time_30_punct'), (44, 15, 'time')]:
            db.session.add(Result(user_id=1, wpm=wpm, accuracy=95, duration=duration, mode=mode))
        db.session.commit()
    page = user.get('/dashboard').text
    assert 'Speed: 71 WPM' in page
    assert 'Speed: 44 WPM' in page  # Oldest format, stored without a limit
    assert 'Speed: 99 WPM' not in page  # Punctuation runs are not standard bests


def test_key_stats_accumulate_with_decay(user):
    user.post('/api/keys', json={'keys': {'q': [10, 2, 1000, 10]}, 'day': today()})
    user.post('/api/keys', json={'keys': {'q': [1, 0, 100, 1]}, 'day': today()})
    assert user.get('/api/keys').json == {'q': pytest.approx([10, 1.8, 1000, 10])}


@pytest.mark.parametrize('keys', [{}, {'qq': [1, 0, 0, 0]}, {'1': [1, 0, 0, 0]}, {'q': [1]}, {'q': [-1, 0, 0, 0]}, {'q': ['1', 0, 0, 0]}])
def test_bad_key_stats_are_rejected(user, keys):
    assert user.post('/api/keys', json={'keys': keys, 'day': today()}).status_code == 400


def test_key_stats_need_login(client):
    assert client.get('/api/keys').json == {}
    assert client.post('/api/keys', json={'keys': {'q': [1, 0, 0, 0]}, 'day': today()}).status_code == 401


def test_clearing_history_and_deleting_account_remove_key_stats(app, user):
    for url in ('/profile/clear-history', '/profile/delete-account'):
        user.post('/api/practice/start')
        user.post('/api/keys', json={'keys': {'q': [1, 0, 0, 0]}, 'day': today(), 'practice': True})
        assert user.post(url).json['status'] == 'success'
        with app.app_context():
            assert [m.query.count() for m in (KeyStat, KeyDay, PracticeDay)] == [0, 0, 0]


def test_dashboard_fastest_test_and_utc_times(app, user):
    with app.app_context():
        when = datetime(2026, 1, 2, 23, 30)
        db.session.add(Result(user_id=1, wpm=91, accuracy=88, duration=30, mode='time_30', timestamp=when))
        db.session.add(Result(user_id=1, wpm=40, accuracy=100, duration=30, mode='time_30', timestamp=when))
        db.session.commit()
    page = user.get('/dashboard').text
    assert re.search(r'fastest test was <strong[^>]*>91.0 WPM</strong> at <strong[^>]*>88.0%</strong>', page)
    assert 'datetime="2026-01-02T23:30:00Z"' in page
    assert user.get('/api/test/history').json[0]['timestamp'] == '2026-01-02T23:30:00Z'
