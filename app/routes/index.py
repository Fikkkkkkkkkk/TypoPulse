import time
from flask import Blueprint, render_template, request, jsonify, session, current_app
from flask_login import current_user
from app.core import practice
from app.core.extensions import db
from app.core.models import KeyStat, TestResult
from app.core.validation import parse_key_stats, parse_result
from app.core.words import generate_words, random_quote

index_bp = Blueprint('index', __name__)

def error(message, status=400):
    return jsonify({'status': 'error', 'message': message}), status

@index_bp.route('/')
def index():
    return render_template('index.html')

@index_bp.route('/api/words')
def get_words():
    count = request.args.get('count', default=50, type=int)
    return jsonify(generate_words(
        count=max(1, min(count, 300)),
        punctuation=request.args.get('punctuation') == '1',
        numbers=request.args.get('numbers') == '1',
        focus=request.args.get('focus', '')[:26].lower()
    ))

@index_bp.route('/api/quote')
def get_quote():
    return jsonify(random_quote())

@index_bp.route('/api/test/start', methods=['POST'])
def start_test_api():
    if current_user.is_authenticated:
        session['test_started_at'] = time.time()
        current_user.started_tests += 1
        db.session.commit()
    return jsonify({'status': 'success'})

@index_bp.route('/api/test/save', methods=['POST'])
def save_test():
    if not current_user.is_authenticated:
        return jsonify({'status': 'guest_mode', 'message': 'Result not saved. Log in to track progress!'}), 200
        
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error('Invalid data')
        
    # Each started test can be saved once
    started_at = session.pop('test_started_at', None)
    elapsed = time.time() - started_at if started_at else None
    
    try:
        fields = parse_result(data, elapsed)
    except ValueError as e:
        return error(str(e))
        
    try:
        db.session.add(TestResult(user_id=current_user.id, **fields))
        db.session.commit()
        return jsonify({'status': 'success', 'message': 'Result saved successfully!'})
    except Exception:
        db.session.rollback()
        current_app.logger.exception('Could not save test result')
        return error('Could not save your result. Please try again.', 500)

@index_bp.route('/api/keys')
def get_keys():
    if not current_user.is_authenticated:
        return jsonify({})
    stats = KeyStat.query.filter_by(user_id=current_user.id).all()
    return jsonify({s.key: [s.hits, s.misses, s.total_ms, s.timed] for s in stats})

@index_bp.route('/api/keys', methods=['POST'])
def save_keys():
    if not current_user.is_authenticated:
        return error('Log in to save key stats.', 401)
    try:
        data = request.get_json(silent=True)
        keys = parse_key_stats(data)
        day = practice.parse_day(data.get('day'))
    except ValueError as e:
        return error(str(e))
        
    existing = {s.key: s for s in KeyStat.query.filter_by(user_id=current_user.id)}
    for key, values in keys.items():
        stat = existing.get(key)
        if stat is None:
            stat = KeyStat(user_id=current_user.id, key=key)
            db.session.add(stat)
        stat.add(*values)
    practice.record_keys(current_user, day, keys)
    
    # Each started practice test can count towards the daily goal once
    counted = data.get('practice') is True and session.pop('practice_started', False)
    if counted:
        practice.record_practice(current_user, day)
    db.session.commit()
    return jsonify({'status': 'success', 'counted': counted, **practice.summary(current_user, day)})

@index_bp.route('/api/practice')
def get_practice():
    if not current_user.is_authenticated:
        return error('Log in to track your practice.', 401)
    try:
        day = practice.parse_day(request.args.get('day'))
    except ValueError as e:
        return error(str(e))
    return jsonify({**practice.summary(current_user, day), 'keys': practice.key_history(current_user, day)})

@index_bp.route('/api/practice/start', methods=['POST'])
def start_practice():
    if current_user.is_authenticated:
        session['practice_started'] = True
    return jsonify({'status': 'success'})

@index_bp.route('/api/practice/goal', methods=['POST'])
def set_practice_goal():
    if not current_user.is_authenticated:
        return error('Log in to set a goal.', 401)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error('Invalid data')
    try:
        day = practice.parse_day(data.get('day'))
        practice.set_goal(current_user, day, data.get('goal'))
    except ValueError as e:
        return error(str(e))
    db.session.commit()
    return jsonify(practice.summary(current_user, day))

@index_bp.route('/api/test/history')
def test_history():
    if not current_user.is_authenticated:
        return jsonify([])
    results = TestResult.query.filter_by(user_id=current_user.id).order_by(TestResult.timestamp.asc()).all()
    history_data = [
        {
            'wpm': r.wpm,
            'accuracy': r.accuracy,
            'timestamp': r.timestamp.strftime('%Y-%m-%dT%H:%M:%SZ')  # UTC
        } for r in results
    ]
    return jsonify(history_data)
