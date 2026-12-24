from flask import Blueprint, render_template
from flask_login import login_required, current_user
from app.core.extensions import db
from app.core.models import TestResult
from app.core.practice import GOALS
from app.core.validation import TIME_LIMITS, WORD_LIMITS

dashboard_bp = Blueprint('dashboard', __name__)

@dashboard_bp.route('/dashboard')
@login_required
def dashboard():
    results = TestResult.query.filter_by(user_id=current_user.id).order_by(TestResult.timestamp.desc()).all()
    
    total_tests = len(results)
    avg_wpm = sum(r.wpm for r in results) / total_tests if total_tests > 0 else 0
    avg_accuracy = sum(r.accuracy for r in results) / total_tests if total_tests > 0 else 0
    
    fastest = max(results, key=lambda r: (r.wpm, r.accuracy), default=None)
    
    # Calculate additional user statistics
    test_completed = total_tests
    
    # Ensure started_tests is at least test_completed
    if current_user.started_tests < test_completed:
        current_user.started_tests = test_completed
        db.session.commit()
        
    test_started = current_user.started_tests
    
    total_seconds = sum(r.duration for r in results)
    minutes, seconds = divmod(total_seconds, 60)
    hours, minutes = divmod(minutes, 60)
    if hours:
        test_time_str = f"{hours}h {minutes}m"
    else:
        test_time_str = f"{minutes}m {seconds}s" if minutes else f"{seconds}s"
    
    # Personal bests for the standard tests (no punctuation or numbers)
    pbs = {}
    for r in results:
        # The oldest results stored just "time", with the limit in duration
        mode = f'time_{r.duration}' if r.mode == 'time' else r.mode.lower()
        best = pbs.get(mode)
        if best is None or (r.wpm, r.accuracy) > (best.wpm, best.accuracy):
            pbs[mode] = r
            
    pb_groups = [
        [(f'{n} Seconds', pbs.get(f'time_{n}')) for n in TIME_LIMITS],
        [(f'{n} Words', pbs.get(f'words_{n}')) for n in WORD_LIMITS]
    ]
    
    return render_template(
        'dashboard.html', 
        results=results, 
        total_tests=total_tests,
        avg_wpm=round(avg_wpm, 1),
        avg_accuracy=round(avg_accuracy, 1),
        fastest=fastest,
        test_started=test_started,
        test_completed=test_completed,
        test_time=test_time_str,
        pb_groups=pb_groups,
        practice_goals=GOALS
    )
