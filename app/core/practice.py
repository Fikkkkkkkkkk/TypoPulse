"""Daily weak-key practice: goals, streaks and each letter's history."""
from datetime import date, datetime, timedelta

from app.core.extensions import db
from app.core.models import KeyDay, PracticeDay

GOALS = (1, 3, 5, 10)  # Practice tests per day
HISTORY_DAYS = 90


def parse_day(value):
    """Return the user's local date, or raise ValueError. Time zones differ from UTC by at most a day."""
    try:
        day = date.fromisoformat(value)
    except (TypeError, ValueError):
        raise ValueError('Invalid date.')
    if abs((day - datetime.utcnow().date()).days) > 1:
        raise ValueError('Invalid date.')
    return day


def streaks(met_days, today):
    """Return (current, best) runs of days in a row that met the goal.

    Today keeps the streak alive until it is over, even if its goal isn't met yet.
    """
    best = run = 0
    previous = None
    for day in sorted(met_days):
        run = run + 1 if previous == day - timedelta(days=1) else 1
        best = max(best, run)
        previous = day
    alive = previous is not None and previous >= today - timedelta(days=1)
    return (run if alive else 0), best


def record_keys(user, day, keys):
    """Add one test's letters to that day's totals."""
    existing = {k.key: k for k in KeyDay.query.filter_by(user_id=user.id, day=day)}
    for key, (hits, misses, total_ms, timed) in keys.items():
        row = existing.get(key)
        if row is None:
            row = KeyDay(user_id=user.id, day=day, key=key, hits=0, misses=0, total_ms=0, timed=0)
            db.session.add(row)
        row.hits += hits
        row.misses += misses
        row.total_ms += total_ms
        row.timed += timed


def record_practice(user, day):
    row = db.session.get(PracticeDay, (user.id, day))
    if row is None:
        row = PracticeDay(user_id=user.id, day=day, tests=0, goal=user.practice_goal)
        db.session.add(row)
    row.tests += 1


def set_goal(user, day, goal):
    if type(goal) is not int or goal not in GOALS:
        raise ValueError('Unknown goal.')
    user.practice_goal = goal
    # Past days keep the goal they had, and so does today once it is met
    row = db.session.get(PracticeDay, (user.id, day))
    if row is not None and row.tests < row.goal:
        row.goal = goal


def summary(user, day):
    rows = PracticeDay.query.filter_by(user_id=user.id).all()
    today = next((r for r in rows if r.day == day), None)
    current, best = streaks({r.day for r in rows if r.tests >= r.goal}, day)
    return {
        'goal': user.practice_goal,
        'today_goal': today.goal if today else user.practice_goal,
        'today': today.tests if today else 0,
        'streak': current,
        'best_streak': best,
    }


def key_history(user, day):
    """Return {letter: [[day, hits, misses, total_ms, timed], ...]}, oldest first."""
    since = day - timedelta(days=HISTORY_DAYS)
    history = {}
    for r in KeyDay.query.filter(KeyDay.user_id == user.id, KeyDay.day >= since).order_by(KeyDay.day):
        history.setdefault(r.key, []).append([r.day.isoformat(), r.hits, r.misses, r.total_ms, r.timed])
    return history
