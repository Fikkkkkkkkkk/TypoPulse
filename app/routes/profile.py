import os
import time
from flask import Blueprint, render_template, request, jsonify, current_app, url_for
from flask_login import login_required, current_user, login_user, logout_user
from app.core.extensions import db
from app.core.models import KeyDay, KeyStat, PracticeDay, TestResult, User
from app.core.validation import MAX_AVATAR_BYTES, check_email, check_password, image_extension

profile_bp = Blueprint('profile', __name__)

@profile_bp.route('/profile')
@login_required
def profile():
    return render_template('profile.html')

@profile_bp.route('/profile/update', methods=['POST'])
@login_required
def update_profile():
    username = request.form.get('username', '').strip()
    email = request.form.get('email', '').strip()
    
    if 'username' not in request.form and 'email' not in request.form:
        return jsonify({'status': 'error', 'message': 'No profile fields were submitted.'}), 400
        
    has_updated = False
    
    if 'username' in request.form:
        if not username:
            return jsonify({'status': 'error', 'message': 'Username cannot be empty.'}), 400
        existing_username = User.query.filter(User.username == username, User.id != current_user.id).first()
        if existing_username:
            return jsonify({'status': 'error', 'message': 'Username is already taken.'}), 400
        current_user.username = username
        has_updated = True
        
    if 'email' in request.form:
        if not email:
            return jsonify({'status': 'error', 'message': 'Email address cannot be empty.'}), 400
        try:
            check_email(email)
        except ValueError as e:
            return jsonify({'status': 'error', 'message': str(e)}), 400
        existing_email = User.query.filter(User.email == email, User.id != current_user.id).first()
        if existing_email:
            return jsonify({'status': 'error', 'message': 'Email is already registered.'}), 400
        current_user.email = email
        has_updated = True
        
    if has_updated:
        try:
            db.session.commit()
            return jsonify({'status': 'success', 'message': 'Profile details updated successfully!', 'username': current_user.username, 'email': current_user.email})
        except Exception as e:
            db.session.rollback()
            return jsonify({'status': 'error', 'message': f'An error occurred: {str(e)}'}), 500
            
    return jsonify({'status': 'error', 'message': 'No changes were made.'}), 400

@profile_bp.route('/profile/password', methods=['POST'])
@login_required
def change_password():
    current_password = request.form.get('current_password', '')
    new_password = request.form.get('new_password', '')
    confirm_password = request.form.get('confirm_password', '')
    
    if not current_password or not new_password or not confirm_password:
        return jsonify({'status': 'error', 'message': 'All password fields are required.'}), 400
        
    if not current_user.check_password(current_password):
        return jsonify({'status': 'error', 'message': 'Current password is incorrect.'}), 400
        
    if new_password != confirm_password:
        return jsonify({'status': 'error', 'message': 'New passwords do not match.'}), 400
        
    try:
        check_password(new_password)
    except ValueError as e:
        return jsonify({'status': 'error', 'message': str(e)}), 400
        
    try:
        current_user.set_password(new_password)
        db.session.commit()
        # Other devices are signed out; keep this one signed in
        login_user(current_user._get_current_object(), remember='remember_token' in request.cookies)
        return jsonify({'status': 'success', 'message': 'Password updated successfully!'})
    except Exception as e:
        db.session.rollback()
        return jsonify({'status': 'error', 'message': f'An error occurred: {str(e)}'}), 500

@profile_bp.route('/profile/clear-history', methods=['POST'])
@login_required
def clear_history():
    try:
        TestResult.query.filter_by(user_id=current_user.id).delete()
        for model in (KeyStat, KeyDay, PracticeDay):
            model.query.filter_by(user_id=current_user.id).delete()
        current_user.started_tests = 0
        db.session.commit()
        return jsonify({'status': 'success', 'message': 'Typing stats history cleared successfully!'})
    except Exception as e:
        db.session.rollback()
        return jsonify({'status': 'error', 'message': f'An error occurred: {str(e)}'}), 500

@profile_bp.route('/profile/delete-account', methods=['POST'])
@login_required
def delete_account():
    try:
        user = User.query.get(current_user.id)
        if user.avatar:
            upload_folder = os.path.join(current_app.root_path, 'static', 'uploads', 'avatars')
            old_path = os.path.join(upload_folder, user.avatar)
            if os.path.exists(old_path):
                try:
                    os.remove(old_path)
                except Exception:
                    pass
        logout_user()
        db.session.delete(user)
        db.session.commit()
        return jsonify({'status': 'success', 'message': 'Your account and history have been permanently deleted.'})
    except Exception as e:
        db.session.rollback()
        return jsonify({'status': 'error', 'message': f'An error occurred: {str(e)}'}), 500

@profile_bp.route('/profile/avatar', methods=['POST'])
@login_required
def upload_avatar():
    if 'avatar' not in request.files:
        return jsonify({'status': 'error', 'message': 'No file part in the upload request.'}), 400
        
    file = request.files['avatar']
    if file.filename == '':
        return jsonify({'status': 'error', 'message': 'No file was selected.'}), 400
        
    data = file.read(MAX_AVATAR_BYTES + 1)
    try:
        ext = image_extension(data)
    except ValueError as e:
        return jsonify({'status': 'error', 'message': str(e)}), 400
        
    filename = f"user_{current_user.id}_{int(time.time())}.{ext}"
    
    upload_folder = os.path.join(current_app.root_path, 'static', 'uploads', 'avatars')
    os.makedirs(upload_folder, exist_ok=True)
    
    if current_user.avatar:
        old_path = os.path.join(upload_folder, current_user.avatar)
        if os.path.exists(old_path):
            try:
                os.remove(old_path)
            except Exception:
                pass
                
    with open(os.path.join(upload_folder, filename), 'wb') as f:
        f.write(data)
    
    try:
        current_user.avatar = filename
        db.session.commit()
        return jsonify({
            'status': 'success', 
            'message': 'Profile picture updated successfully!',
            'filename': filename,
            'url': url_for('static', filename='uploads/avatars/' + filename)
        })
    except Exception as e:
        db.session.rollback()
        return jsonify({'status': 'error', 'message': f'Database error: {str(e)}'}), 500

@profile_bp.route('/profile/avatar/remove', methods=['POST'])
@login_required
def remove_avatar():
    if current_user.avatar:
        upload_folder = os.path.join(current_app.root_path, 'static', 'uploads', 'avatars')
        old_path = os.path.join(upload_folder, current_user.avatar)
        if os.path.exists(old_path):
            try:
                os.remove(old_path)
            except Exception:
                pass
        try:
            current_user.avatar = None
            db.session.commit()
            return jsonify({'status': 'success', 'message': 'Profile picture removed.'})
        except Exception as e:
            db.session.rollback()
            return jsonify({'status': 'error', 'message': f'Database error: {str(e)}'}), 500
    return jsonify({'status': 'error', 'message': 'No avatar to remove.'}), 400
