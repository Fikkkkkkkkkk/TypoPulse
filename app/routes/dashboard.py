from flask import Blueprint, render_template
from flask_login import login_required, current_user
from app.core.extensions import db
from app.core.models import TestResult

dashboard_bp = Blueprint('dashboard', __name__)

@dashboard_bp.route('/dashboard')
@login_required
def dashboard():
    results = TestResult.query.filter_by(user_id=current_user.id).order_by(TestResult.timestamp.desc()).all()
    
    total_tests = len(results)
    avg_wpm = sum(r.wpm for r in results) / total_tests if total_tests > 0 else 0
    avg_accuracy = sum(r.accuracy for r in results) / total_tests if total_tests > 0 else 0
    
    pb_wpm = db.session.query(db.func.max(TestResult.wpm)).filter_by(user_id=current_user.id).scalar() or 0
    pb_accuracy = db.session.query(db.func.max(TestResult.accuracy)).filter_by(user_id=current_user.id).scalar() or 0
    
    # Calculate additional user statistics
    test_completed = total_tests
    
    # Ensure started_tests is at least test_completed
    if current_user.started_tests < test_completed:
        current_user.started_tests = test_completed
        db.session.commit()
        
    test_started = current_user.started_tests
    
    total_seconds = sum(r.duration for r in results)
    minutes = total_seconds // 60
    seconds = total_seconds % 60
    test_time_str = f"{minutes}m {seconds}s" if minutes > 0 else f"{seconds}s"
    
    # Personal bests by category
    pb_time_15 = {"wpm": 0, "accuracy": 0}
    pb_time_30 = {"wpm": 0, "accuracy": 0}
    pb_time_60 = {"wpm": 0, "accuracy": 0}
    pb_time_120 = {"wpm": 0, "accuracy": 0}
    
    pb_words_10 = {"wpm": 0, "accuracy": 0}
    pb_words_25 = {"wpm": 0, "accuracy": 0}
    pb_words_50 = {"wpm": 0, "accuracy": 0}
    pb_words_100 = {"wpm": 0, "accuracy": 0}
    
    for r in results:
        mode_str = r.mode.lower()
        if 'time' in mode_str:
            tgt_time = r.duration
            if '_' in mode_str:
                try:
                    tgt_time = int(mode_str.split('_')[1])
                except ValueError:
                    pass
            
            if tgt_time == 15:
                if r.wpm > pb_time_15["wpm"] or (r.wpm == pb_time_15["wpm"] and r.accuracy > pb_time_15["accuracy"]):
                    pb_time_15 = {"wpm": round(r.wpm, 1), "accuracy": round(r.accuracy, 1)}
            elif tgt_time == 30:
                if r.wpm > pb_time_30["wpm"] or (r.wpm == pb_time_30["wpm"] and r.accuracy > pb_time_30["accuracy"]):
                    pb_time_30 = {"wpm": round(r.wpm, 1), "accuracy": round(r.accuracy, 1)}
            elif tgt_time == 60:
                if r.wpm > pb_time_60["wpm"] or (r.wpm == pb_time_60["wpm"] and r.accuracy > pb_time_60["accuracy"]):
                    pb_time_60 = {"wpm": round(r.wpm, 1), "accuracy": round(r.accuracy, 1)}
            elif tgt_time == 120:
                if r.wpm > pb_time_120["wpm"] or (r.wpm == pb_time_120["wpm"] and r.accuracy > pb_time_120["accuracy"]):
                    pb_time_120 = {"wpm": round(r.wpm, 1), "accuracy": round(r.accuracy, 1)}
        elif 'words' in mode_str:
            word_count = None
            if '_' in mode_str:
                try:
                    word_count = int(mode_str.split('_')[1])
                except ValueError:
                    pass
            
            if word_count == 10:
                if r.wpm > pb_words_10["wpm"] or (r.wpm == pb_words_10["wpm"] and r.accuracy > pb_words_10["accuracy"]):
                    pb_words_10 = {"wpm": round(r.wpm, 1), "accuracy": round(r.accuracy, 1)}
            elif word_count == 25:
                if r.wpm > pb_words_25["wpm"] or (r.wpm == pb_words_25["wpm"] and r.accuracy > pb_words_25["accuracy"]):
                    pb_words_25 = {"wpm": round(r.wpm, 1), "accuracy": round(r.accuracy, 1)}
            elif word_count == 50:
                if r.wpm > pb_words_50["wpm"] or (r.wpm == pb_words_50["wpm"] and r.accuracy > pb_words_50["accuracy"]):
                    pb_words_50 = {"wpm": round(r.wpm, 1), "accuracy": round(r.accuracy, 1)}
            elif word_count == 100:
                if r.wpm > pb_words_100["wpm"] or (r.wpm == pb_words_100["wpm"] and r.accuracy > pb_words_100["accuracy"]):
                    pb_words_100 = {"wpm": round(r.wpm, 1), "accuracy": round(r.accuracy, 1)}
                    
    return render_template(
        'dashboard.html', 
        results=results, 
        total_tests=total_tests,
        avg_wpm=round(avg_wpm, 1),
        avg_accuracy=round(avg_accuracy, 1),
        pb_wpm=round(pb_wpm, 1),
        pb_accuracy=round(pb_accuracy, 1),
        test_started=test_started,
        test_completed=test_completed,
        test_time=test_time_str,
        pb_time_15=pb_time_15,
        pb_time_30=pb_time_30,
        pb_time_60=pb_time_60,
        pb_time_120=pb_time_120,
        pb_words_10=pb_words_10,
        pb_words_25=pb_words_25,
        pb_words_50=pb_words_50,
        pb_words_100=pb_words_100
    )
