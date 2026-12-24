"""Builds the text for typing tests."""
import json
import random
from functools import lru_cache
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / 'static' / 'data'


@lru_cache(maxsize=None)
def _load(filename):
    with open(DATA_DIR / filename, encoding='utf-8') as f:
        return json.load(f)


def word_pool():
    return _load('words.json')['english']


def random_quote():
    return random.choice(_load('quotes.json'))


def generate_words(count, punctuation=False, numbers=False, focus=''):
    """Return `count` words. `focus` limits them to words using those letters."""
    pool = word_pool()
    # One list per focus letter, so rare letters get as much practice as common ones
    pools = [[w for w in pool if letter in w] for letter in focus]
    pools = [p for p in pools if p] or [pool]

    words = []
    for _ in range(count):
        choices = random.choice(pools)
        word = random.choice(choices)
        while words and word == words[-1] and len(choices) > 1:
            word = random.choice(choices)
        words.append(word)

    if numbers:
        words = [str(random.randint(0, 9999)) if random.random() < 0.12 else w for w in words]
    if punctuation:
        words = _punctuate(words)
    return words


def _punctuate(words):
    result = []
    left = 0  # Words left in the current sentence
    for i, word in enumerate(words):
        if word == 'i':
            word = 'I'
        if left == 0:
            left = random.randint(5, 12)
            word = word[0].upper() + word[1:]
        left -= 1

        if left == 0 or i == len(words) - 1:
            word += random.choice('.....?!')
        else:
            roll = random.random()
            if roll < 0.10:
                word += ','
            elif roll < 0.12:
                word += ';'
            elif roll < 0.15:
                word = f'"{word}"'
        result.append(word)
    return result
