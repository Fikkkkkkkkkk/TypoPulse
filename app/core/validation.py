"""Checks on values sent by the browser."""
import re
from urllib.parse import urlparse

MAX_WPM = 300
MAX_DURATION = 3600
CLOCK_TOLERANCE = 2  # Seconds allowed for rounding and network delay

MIN_PASSWORD_LENGTH = 6
MAX_EMAIL_LENGTH = 120
EMAIL_PATTERN = re.compile(r'[^@\s]+@[^@\s.]+(\.[^@\s.]+)+')

MAX_AVATAR_BYTES = 2 * 1024 * 1024
IMAGE_SIGNATURES = {
    b'\x89PNG\r\n\x1a\n': 'png',
    b'\xff\xd8\xff': 'jpg',
    b'GIF87a': 'gif',
    b'GIF89a': 'gif',
}

TIME_LIMITS = (15, 30, 60, 120)
WORD_LIMITS = (10, 25, 50, 100)
OPTION_SUFFIXES = ('', '_punct', '_num', '_punct_num')

VALID_MODES = {'quote'} | {
    f'{kind}_{limit}{suffix}'
    for kind, limits in (('time', TIME_LIMITS), ('words', WORD_LIMITS))
    for limit in limits
    for suffix in OPTION_SUFFIXES
}


def is_safe_redirect(target):
    """True only for a path on this site, such as /dashboard?x=1."""
    if not target or not target.startswith('/') or target.startswith('//'):
        return False
    # Browsers read a backslash as a slash and drop control characters
    if '\\' in target or any(ord(c) < 32 for c in target):
        return False
    parts = urlparse(target)
    return not parts.scheme and not parts.netloc


def check_email(email):
    if len(email) > MAX_EMAIL_LENGTH or not EMAIL_PATTERN.fullmatch(email):
        raise ValueError('Please enter a valid email address.')


def check_password(password):
    if len(password) < MIN_PASSWORD_LENGTH:
        raise ValueError(f'Password must be at least {MIN_PASSWORD_LENGTH} characters long.')


def image_extension(data):
    """Return the file extension for an uploaded picture, judged by its contents."""
    if len(data) > MAX_AVATAR_BYTES:
        raise ValueError(f'Pictures can be up to {MAX_AVATAR_BYTES // 1024 // 1024} MB.')
    for signature, extension in IMAGE_SIGNATURES.items():
        if data.startswith(signature):
            return extension
    raise ValueError('Allowed image types are: png, jpg, jpeg, gif.')


def parse_result(data, elapsed):
    """Return clean result fields, or raise ValueError with a user-facing message.

    `elapsed` is the server's own measure of seconds since the test started.
    """
    try:
        wpm = float(data['wpm'])
        accuracy = float(data['accuracy'])
        duration = int(data['duration'])
    except (KeyError, TypeError, ValueError, OverflowError):
        raise ValueError('Missing or invalid fields.')

    mode = data.get('mode')
    if not isinstance(mode, str) or mode not in VALID_MODES:
        raise ValueError('Unknown test mode.')
    # Written as "not in range" so that NaN is rejected too
    if not 0 <= wpm <= MAX_WPM:
        raise ValueError(f'WPM must be between 0 and {MAX_WPM}.')
    if not 0 <= accuracy <= 100:
        raise ValueError('Accuracy must be between 0 and 100.')
    if not 1 <= duration <= MAX_DURATION:
        raise ValueError('Invalid test duration.')
    if mode.startswith('time_') and duration != int(mode.split('_')[1]):
        raise ValueError('Duration does not match the test mode.')
    if elapsed is None or elapsed + CLOCK_TOLERANCE < duration:
        raise ValueError('This result does not match a test you started.')

    return {'wpm': wpm, 'accuracy': accuracy, 'duration': duration, 'mode': mode}


def parse_key_stats(data):
    """Return {letter: (hits, misses, total_ms, timed)}, or raise ValueError."""
    keys = data.get('keys') if isinstance(data, dict) else None
    if not isinstance(keys, dict) or not keys:
        raise ValueError('Missing key data.')

    clean = {}
    for key, values in keys.items():
        if len(key) != 1 or not 'a' <= key <= 'z':
            raise ValueError('Unknown key.')
        if not isinstance(values, list) or len(values) != 4:
            raise ValueError('Invalid key data.')
        if not all(type(v) in (int, float) and 0 <= v <= 10_000_000 for v in values):
            raise ValueError('Invalid key data.')
        clean[key] = tuple(values)
    return clean
