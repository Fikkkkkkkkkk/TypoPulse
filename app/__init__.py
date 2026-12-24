import os
from flask import Flask, flash, jsonify, redirect, request, url_for
from dotenv import load_dotenv
from flask_wtf.csrf import CSRFError
from sqlalchemy import text
from werkzeug.middleware.proxy_fix import ProxyFix
from app.core.extensions import csrf, db, login_manager
from app.core.validation import MAX_AVATAR_BYTES

load_dotenv()

def create_app(test_config=None):
    app = Flask(__name__)
    
    # Configure application parameters
    app.config['SECRET_KEY'] = os.getenv('SECRET_KEY')
    app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL', 'sqlite:///typing_test.db')
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
    app.config['WTF_CSRF_TIME_LIMIT'] = None  # Valid for the whole session; typing pages stay open for hours
    app.config['MAX_CONTENT_LENGTH'] = MAX_AVATAR_BYTES + 1024 * 1024  # Largest request: a picture plus form data
    app.config['SITE_URL'] = os.getenv('SITE_URL')
    app.config['MAIL_HOST'] = os.getenv('MAIL_HOST')
    app.config['MAIL_PORT'] = int(os.getenv('MAIL_PORT') or 587)
    app.config['MAIL_USERNAME'] = os.getenv('MAIL_USERNAME')
    app.config['MAIL_PASSWORD'] = os.getenv('MAIL_PASSWORD')
    app.config['MAIL_FROM'] = os.getenv('MAIL_FROM')
    app.config['PROXY_COUNT'] = int(os.getenv('PROXY_COUNT') or 0)
    app.config.update(test_config or {})
    
    if not app.config['SECRET_KEY']:
        raise RuntimeError('SECRET_KEY is not set. Copy .env.example to .env and add a key.')
    
    # Behind a proxy, read visitors' real addresses so login limits apply to each visitor
    if app.config['PROXY_COUNT']:
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=app.config['PROXY_COUNT'], x_proto=app.config['PROXY_COUNT'])
    
    # Initialize extensions with app instance
    db.init_app(app)
    csrf.init_app(app)
    
    @app.errorhandler(CSRFError)
    def handle_csrf_error(error):
        message = 'Your session has expired. Please refresh the page and try again.'
        if request.path.startswith('/api/') or request.headers.get('X-Requested-With') == 'XMLHttpRequest':
            return jsonify({'status': 'error', 'message': message}), 400
        flash(message, 'error')
        return redirect(url_for('index.index'))
    
    @app.errorhandler(413)
    def handle_too_large(error):
        return jsonify({'status': 'error', 'message': 'That upload is too large.'}), 413
    
    # Login Configuration
    login_manager.login_view = 'auth.login'  # Points to auth.login Blueprint route
    login_manager.login_message_category = 'info'
    login_manager.init_app(app)
    
    # Register user loader callback
    from app.core.models import User
    
    @login_manager.user_loader
    def load_user(user_id):
        number, _, fingerprint = user_id.partition('-')
        user = db.session.get(User, int(number)) if number.isdigit() else None
        return user if user and user.password_fingerprint == fingerprint else None
        
    # Import and register blueprints from routes folder
    from app.routes.index import index_bp
    from app.routes.dashboard import dashboard_bp
    from app.routes.auth import auth_bp
    from app.routes.profile import profile_bp
    from app.routes.settings import settings_bp
    
    app.register_blueprint(index_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(profile_bp)
    app.register_blueprint(settings_bp)
    
    # Ensure tables are created inside application context
    with app.app_context():
        db.create_all()
        # SQLite migration to add started_tests column if not exists
        try:
            db.session.execute(text('ALTER TABLE users ADD COLUMN started_tests INTEGER DEFAULT 0'))
            db.session.commit()
        except Exception:
            db.session.rollback()
            
        # SQLite migration to add avatar column if not exists
        try:
            db.session.execute(text('ALTER TABLE users ADD COLUMN avatar VARCHAR(256) DEFAULT NULL'))
            db.session.commit()
        except Exception:
            db.session.rollback()
            
        # SQLite migration to add practice_goal column if not exists
        try:
            db.session.execute(text('ALTER TABLE users ADD COLUMN practice_goal INTEGER NOT NULL DEFAULT 3'))
            db.session.commit()
        except Exception:
            db.session.rollback()
        
    return app
