import hashlib
from datetime import datetime
from flask_login import UserMixin
from werkzeug.security import generate_password_hash, check_password_hash
from app.core.extensions import db

class User(db.Model, UserMixin):
    __tablename__ = 'users'
    
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(256), nullable=False)
    started_tests = db.Column(db.Integer, default=0, nullable=False)
    practice_goal = db.Column(db.Integer, default=3, server_default='3', nullable=False)  # Practice tests per day
    avatar = db.Column(db.String(256), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    # Relationship to test results
    test_results = db.relationship('TestResult', backref='user', lazy=True, cascade="all, delete-orphan")
    key_stats = db.relationship('KeyStat', backref='user', lazy=True, cascade="all, delete-orphan")
    key_days = db.relationship('KeyDay', lazy=True, cascade="all, delete-orphan")
    practice_days = db.relationship('PracticeDay', lazy=True, cascade="all, delete-orphan")

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    @property
    def password_fingerprint(self):
        return hashlib.sha256(self.password_hash.encode()).hexdigest()[:16]

    def get_id(self):
        # Kept in the login cookie, so changing the password signs out every other device
        return f'{self.id}-{self.password_fingerprint}'

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

class Attempt(db.Model):
    """A failed login or a reset request, kept briefly to limit repeats."""
    __tablename__ = 'attempts'
    
    id = db.Column(db.Integer, primary_key=True)
    key = db.Column(db.String(200), nullable=False, index=True)
    created_at = db.Column(db.DateTime, nullable=False)

class TestResult(db.Model):
    __tablename__ = 'test_results'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    wpm = db.Column(db.Float, nullable=False)
    accuracy = db.Column(db.Float, nullable=False)
    duration = db.Column(db.Integer, nullable=False)  # in seconds
    mode = db.Column(db.String(20), nullable=False, default='time')
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

class KeyStat(db.Model):
    """How well a user types one letter. Older tests count for less over time."""
    __tablename__ = 'key_stats'
    
    DECAY = 0.9  # Weight kept by past data each time new data arrives
    
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    key = db.Column(db.String(1), primary_key=True)
    hits = db.Column(db.Float, nullable=False, default=0)
    misses = db.Column(db.Float, nullable=False, default=0)
    total_ms = db.Column(db.Float, nullable=False, default=0)
    timed = db.Column(db.Float, nullable=False, default=0)  # Keystrokes included in total_ms

    def add(self, hits, misses, total_ms, timed):
        self.hits = (self.hits or 0) * self.DECAY + hits
        self.misses = (self.misses or 0) * self.DECAY + misses
        self.total_ms = (self.total_ms or 0) * self.DECAY + total_ms
        self.timed = (self.timed or 0) * self.DECAY + timed

class KeyDay(db.Model):
    """One letter's totals for one day, in the user's own time zone."""
    __tablename__ = 'key_days'
    
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    day = db.Column(db.Date, primary_key=True)
    key = db.Column(db.String(1), primary_key=True)
    hits = db.Column(db.Integer, nullable=False, default=0)
    misses = db.Column(db.Integer, nullable=False, default=0)
    total_ms = db.Column(db.Float, nullable=False, default=0)
    timed = db.Column(db.Integer, nullable=False, default=0)

class PracticeDay(db.Model):
    """Practice tests finished on one day, and the goal that applied then."""
    __tablename__ = 'practice_days'
    
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    day = db.Column(db.Date, primary_key=True)
    tests = db.Column(db.Integer, nullable=False, default=0)
    goal = db.Column(db.Integer, nullable=False)
