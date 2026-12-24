from flask import Blueprint, render_template, request, redirect, url_for, flash, make_response
from flask_login import login_user, logout_user, login_required, current_user
from app.core import password_reset, throttle
from app.core.extensions import db
from app.core.models import User
from app.core.validation import check_email, check_password, is_safe_redirect

auth_bp = Blueprint('auth', __name__)

def plural_minutes(n):
    return f"{n} minute{'' if n == 1 else 's'}"

@auth_bp.route('/register', methods=['GET', 'POST'])
def register():
    if current_user.is_authenticated:
        return redirect(url_for('index.index'))
        
    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        email = request.form.get('email', '').strip()
        password = request.form.get('password', '')
        
        if not username or not email or not password:
            flash('All fields are required.', 'error')
            return render_template('auth/register.html')
            
        try:
            check_email(email)
            check_password(password)
        except ValueError as e:
            flash(str(e), 'error')
            return render_template('auth/register.html')
            
        # Check existing user
        if User.query.filter_by(username=username).first():
            flash('Username is already taken.', 'error')
            return render_template('auth/register.html')
            
        if User.query.filter_by(email=email).first():
            flash('Email is already registered.', 'error')
            return render_template('auth/register.html')
            
        # Create user
        new_user = User(username=username, email=email)
        new_user.set_password(password)
        
        db.session.add(new_user)
        db.session.commit()
        
        # Log the user in automatically
        login_user(new_user)
        
        flash(f'Account created and logged in! Welcome, {new_user.username}!', 'success')
        return redirect(url_for('index.index'))
        
    return render_template('auth/register.html')

@auth_bp.route('/login', methods=['GET', 'POST'])
def login():
    if current_user.is_authenticated:
        return redirect(url_for('index.index'))
        
    if request.method == 'POST':
        email_or_username = request.form.get('login_identifier', '').strip()
        password = request.form.get('password', '')
        remember = True if request.form.get('remember') else False
        
        if not email_or_username or not password:
            flash('Please fill in all fields.', 'error')
            return render_template('auth/login.html')
            
        # Find user
        user = User.query.filter(
            (User.email == email_or_username) | (User.username == email_or_username)
        ).first()
        
        # Email and username logins to one account share a count
        address = f'login:{request.remote_addr}'
        account = f'{address}:{user.id if user else email_or_username.lower()[:100]}'
        wait = throttle.minutes_to_wait({
            account: throttle.LOGIN_LIMIT,
            address: throttle.LOGIN_LIMIT_PER_ADDRESS,
        })
        if wait:
            flash(f'Too many failed logins. Please try again in {plural_minutes(wait)}.', 'error')
            return render_template('auth/login.html'), 429
            
        if user and user.check_password(password):
            throttle.clear(account)
            login_user(user, remember=remember)
            flash(f'Welcome back, {user.username}!', 'success')
            next_page = request.args.get('next')
            return redirect(next_page if is_safe_redirect(next_page) else url_for('index.index'))
        else:
            throttle.record([account, address])
            flash('Login failed. Please check your username/email and password.', 'error')
            
    return render_template('auth/login.html')

@auth_bp.route('/logout', methods=['POST'])
@login_required
def logout():
    logout_user()
    flash('You have been logged out.', 'info')
    return redirect(url_for('index.index'))

@auth_bp.route('/forgot-password', methods=['GET', 'POST'])
def forgot_password():
    if request.method == 'POST':
        email = request.form.get('email', '').strip().lower()
        try:
            check_email(email)
        except ValueError as e:
            flash(str(e), 'error')
            return render_template('auth/forgot_password.html')
            
        address = f'reset:{request.remote_addr}'
        account = f'reset-email:{email}'
        wait = throttle.minutes_to_wait({
            account: throttle.RESET_LIMIT,
            address: throttle.RESET_LIMIT_PER_ADDRESS,
        })
        if wait:
            flash(f'Too many reset requests. Please try again in {plural_minutes(wait)}.', 'error')
            return render_template('auth/forgot_password.html'), 429
        throttle.record([account, address])
        
        for user in User.query.filter(db.func.lower(User.email) == email):
            password_reset.send_reset_link(user)
        # The same answer either way, so this page can't be used to find out who has an account
        return render_template('auth/forgot_password.html', sent=True, minutes=password_reset.LINK_MINUTES)
        
    return render_template('auth/forgot_password.html')

@auth_bp.route('/reset-password/<token>', methods=['GET', 'POST'])
def reset_password(token):
    user = password_reset.user_from_token(token)
    if user is None:
        flash('This reset link has expired or was already used. Please request a new one.', 'error')
        return redirect(url_for('auth.forgot_password'))
        
    if request.method == 'POST':
        password = request.form.get('password', '')
        try:
            check_password(password)
            if password != request.form.get('confirm_password', ''):
                raise ValueError('Passwords do not match.')
        except ValueError as e:
            flash(str(e), 'error')
        else:
            user.set_password(password)
            db.session.commit()
            throttle.clear(f'login:{request.remote_addr}:{user.id}')  # Let them log in right away
            logout_user()
            flash('Password changed. Please log in with your new password.', 'success')
            return redirect(url_for('auth.login'))
            
    # Keep the link out of caches and away from other sites
    response = make_response(render_template('auth/reset_password.html'))
    response.headers['Cache-Control'] = 'no-store'
    response.headers['Referrer-Policy'] = 'same-origin'
    return response
