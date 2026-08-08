import os
import json
import random
from flask import Blueprint, render_template, request, jsonify, current_app
from flask_login import current_user
from app.core.extensions import db
from app.core.models import TestResult

index_bp = Blueprint('index', __name__)

@index_bp.route('/')
def index():
    return render_template('index.html')

@index_bp.route('/api/words')
def get_words():
    count = request.args.get('count', default=50, type=int)
    count = min(count, 300)
    
    try:
        # Load from the global static/data folder
        words_file_path = os.path.join(current_app.root_path, 'static', 'data', 'words.json')
        with open(words_file_path, 'r') as f:
            data = json.load(f)
            words_pool = data.get('english_200', [])
    except Exception as e:
        words_pool = ["the", "be", "to", "of", "and", "a", "in", "that", "have", "i", "it", "for", "not", "on", "with"]
        
    selected = []
    for _ in range(count):
        selected.append(random.choice(words_pool))
        
    return jsonify(selected)

@index_bp.route('/api/test/start', methods=['POST'])
def start_test_api():
    if current_user.is_authenticated:
        current_user.started_tests += 1
        db.session.commit()
    return jsonify({'status': 'success'})

@index_bp.route('/api/test/save', methods=['POST'])
def save_test():
    if not current_user.is_authenticated:
        return jsonify({'status': 'guest_mode', 'message': 'Result not saved. Log in to track progress!'}), 200
        
    data = request.get_json()
    if not data:
        return jsonify({'status': 'error', 'message': 'Invalid data'}), 400
        
    wpm = data.get('wpm')
    accuracy = data.get('accuracy')
    duration = data.get('duration')
    mode = data.get('mode', 'time')
    
    if wpm is None or accuracy is None or duration is None:
        return jsonify({'status': 'error', 'message': 'Missing fields'}), 400
        
    try:
        new_result = TestResult(
            user_id=current_user.id,
            wpm=float(wpm),
            accuracy=float(accuracy),
            duration=int(duration),
            mode=str(mode)
        )
        db.session.add(new_result)
        db.session.commit()
        
        # Ensure started_tests is at least the updated completed count
        total_completed = TestResult.query.filter_by(user_id=current_user.id).count()
        if current_user.started_tests < total_completed:
            current_user.started_tests = total_completed
            db.session.commit()
            
        return jsonify({'status': 'success', 'message': 'Result saved successfully!'})
    except Exception as e:
        db.session.rollback()
        return jsonify({'status': 'error', 'message': str(e)}), 500

@index_bp.route('/api/test/history')
def test_history():
    if not current_user.is_authenticated:
        return jsonify([])
    results = TestResult.query.filter_by(user_id=current_user.id).order_by(TestResult.timestamp.asc()).all()
    history_data = [
        {
            'wpm': r.wpm,
            'accuracy': r.accuracy,
            'timestamp': r.timestamp.strftime('%Y-%m-%d %H:%M')
        } for r in results
    ]
    return jsonify(history_data)
