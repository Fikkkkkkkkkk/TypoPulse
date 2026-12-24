"""Password reset links and the email that carries them."""
import smtplib
import ssl
from email.message import EmailMessage
from threading import Thread

from flask import current_app, request, url_for
from itsdangerous import BadSignature, URLSafeTimedSerializer

from app.core.extensions import db
from app.core.models import User

LINK_MINUTES = 60


def _serializer():
    return URLSafeTimedSerializer(current_app.config['SECRET_KEY'], salt='password-reset')


def make_token(user):
    # The fingerprint changes with the password, so each link works only once
    return _serializer().dumps([user.id, user.password_fingerprint])


def user_from_token(token):
    try:
        user_id, fingerprint = _serializer().loads(token, max_age=LINK_MINUTES * 60)
    except (BadSignature, TypeError, ValueError):
        return None
    user = db.session.get(User, user_id)
    return user if user and user.password_fingerprint == fingerprint else None


def send_reset_link(user):
    app = current_app._get_current_object()
    path = url_for('auth.reset_password', token=make_token(user))
    # The address a browser sends can be faked, so only trust it while developing
    site = app.config['SITE_URL'] or (request.url_root if app.debug else None)
    if not site:
        app.logger.error('Password reset email not sent: SITE_URL is not set.')
        return
    link = site.rstrip('/') + path

    if not app.config['MAIL_HOST']:
        if app.debug:
            app.logger.warning('No email service is set up. Password reset link: %s', link)
        else:
            app.logger.error('Password reset email not sent: MAIL_HOST is not set.')
        return

    message = EmailMessage()
    message['Subject'] = 'Reset your TypoPulse password'
    message['From'] = app.config['MAIL_FROM'] or app.config['MAIL_USERNAME']
    message['To'] = user.email
    message.set_content(
        f'Hi {user.username},\n\n'
        f'Use this link to choose a new password. It works once, for {LINK_MINUTES} minutes:\n\n{link}\n\n'
        "If you didn't ask for this, you can ignore this email. Your password hasn't changed.\n"
    )
    # Sent in the background, so the page takes the same time whether or not the account exists
    Thread(target=_deliver, args=(app, message), daemon=True).start()


def _deliver(app, message):
    config = app.config
    try:
        context = ssl.create_default_context()
        if config['MAIL_PORT'] == 465:
            server = smtplib.SMTP_SSL(config['MAIL_HOST'], 465, timeout=15, context=context)
        else:
            server = smtplib.SMTP(config['MAIL_HOST'], config['MAIL_PORT'], timeout=15)
        with server:
            if config['MAIL_PORT'] != 465:
                server.starttls(context=context)
            if config['MAIL_USERNAME']:
                server.login(config['MAIL_USERNAME'], config['MAIL_PASSWORD'])
            server.send_message(message)
    except (OSError, smtplib.SMTPException):
        app.logger.exception('Could not send the password reset email')
