"""Limits on repeated attempts, kept in the database so they survive a restart."""
import math
from datetime import datetime, timedelta

from app.core.extensions import db
from app.core.models import Attempt

WINDOW = timedelta(minutes=15)

# Failed logins are counted per account and address together, so a stranger
# can't lock someone else out of their account
LOGIN_LIMIT = 5
LOGIN_LIMIT_PER_ADDRESS = 20
RESET_LIMIT = 3
RESET_LIMIT_PER_ADDRESS = 10


def minutes_to_wait(limits):
    """Return 0 if every {key: limit} has attempts left, or the minutes until one frees up."""
    since = datetime.utcnow() - WINDOW
    wait = timedelta()
    for key, limit in limits.items():
        recent = (Attempt.query.filter(Attempt.key == key, Attempt.created_at > since)
                  .order_by(Attempt.created_at.desc()).limit(limit).all())
        if len(recent) == limit:
            wait = max(wait, recent[-1].created_at - since)
    return math.ceil(wait.total_seconds() / 60)


def record(keys):
    now = datetime.utcnow()
    Attempt.query.filter(Attempt.created_at <= now - WINDOW).delete()
    for key in keys:
        db.session.add(Attempt(key=key, created_at=now))
    db.session.commit()


def clear(key):
    Attempt.query.filter_by(key=key).delete()
    db.session.commit()
