from datetime import date, datetime, timedelta

import pytest

from app.core.extensions import db
from app.core.models import PracticeDay
from app.core.practice import streaks

TODAY = datetime.utcnow().date()
KEYS = {'q': [8, 2, 2000, 10]}


def days_ago(*numbers):
    return {TODAY - timedelta(days=n) for n in numbers}


@pytest.mark.parametrize('met, expected', [
    (days_ago(), (0, 0)),
    (days_ago(0), (1, 1)),
    (days_ago(1, 2), (2, 2)),       # Today isn't over, so the streak is still alive
    (days_ago(0, 1, 3, 4, 5), (2, 3)),
    (days_ago(2, 3), (0, 2)),
])
def test_streaks(met, expected):
    assert streaks(met, TODAY) == expected


def test_streak_crosses_month_end():
    assert streaks({date(2026, 2, 28), date(2026, 3, 1)}, date(2026, 3, 1)) == (2, 2)


def practise(client, day=TODAY, begin=True):
    if begin:
        client.post('/api/practice/start')
    return client.post('/api/keys', json={'keys': KEYS, 'day': day.isoformat(), 'practice': True}).json


def progress(client, day=TODAY):
    return client.get('/api/practice', query_string={'day': day.isoformat()}).json


def test_practice_counts_once_per_started_test(user):
    assert practise(user)['today'] == 1
    assert practise(user, begin=False)['counted'] is False
    # Other tests add letters but don't count towards the goal
    user.post('/api/test/start')
    user.post('/api/keys', json={'keys': KEYS, 'day': TODAY.isoformat()})
    assert practise(user, begin=False)['counted'] is False
    result = progress(user)
    assert result['today'] == 1
    assert result['keys'] == {'q': [[TODAY.isoformat(), 32, 8, 8000, 40]]}


def test_goal_and_streak(app, user):
    with app.app_context():
        db.session.add(PracticeDay(user_id=1, day=TODAY - timedelta(days=1), tests=1, goal=1))
        db.session.commit()

    def set_goal(goal):
        return user.post('/api/practice/goal', json={'goal': goal, 'day': TODAY.isoformat()})

    assert practise(user)['streak'] == 1  # 1 of 3 today
    assert set_goal(1).json['streak'] == 2
    # A higher goal doesn't take away a day that already counted
    raised = set_goal(10).json
    assert (raised['goal'], raised['today_goal'], raised['streak']) == (10, 1, 2)
    for bad in (0, 2, '3', True, None):
        assert set_goal(bad).status_code == 400


@pytest.mark.parametrize('day', ['', 'soon', '2020-01-01', (TODAY + timedelta(days=2)).isoformat()])
def test_bad_days_are_rejected(user, day):
    assert user.get('/api/practice', query_string={'day': day}).status_code == 400
    assert user.post('/api/practice/goal', json={'goal': 3, 'day': day}).status_code == 400
    assert user.post('/api/keys', json={'keys': KEYS, 'day': day}).status_code == 400


def test_practice_needs_login(client):
    assert client.get('/api/practice').status_code == 401
    assert client.post('/api/practice/goal', json={}).status_code == 401
