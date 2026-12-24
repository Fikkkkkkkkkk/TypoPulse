import string

from app.core.words import _load, generate_words, word_pool


def test_word_list_has_no_repeats_and_covers_every_letter():
    pool = word_pool()
    assert len(pool) == len(set(pool))
    for letter in string.ascii_lowercase:
        assert sum(letter in w for w in pool) >= 10, letter


def test_plain_words():
    words = generate_words(200)
    assert len(words) == 200
    assert all(w.isalpha() and w.islower() for w in words)
    assert all(a != b for a, b in zip(words, words[1:]))


def test_punctuation_and_numbers():
    words = generate_words(300, punctuation=True, numbers=True)
    first = words[0].lstrip('"')[0]  # The first word may be in quotes
    assert first.isupper() or first.isdigit()
    assert words[-1][-1] in '.?!'
    assert any(w.strip('.,;?!"').isdigit() for w in words)


def test_focus_letters():
    assert all('q' in w or 'z' in w for w in generate_words(50, focus='qz'))
    assert len(generate_words(5, focus='!')) == 5


def test_quotes_can_be_typed():
    for quote in _load('quotes.json'):
        assert quote['text'].isascii() and '  ' not in quote['text']
        assert quote['source']


def test_api_limits(client):
    assert len(client.get('/api/words?count=9999').json) == 300
    assert len(client.get('/api/words?count=-5').json) == 1
    assert set(client.get('/api/quote').json) == {'text', 'source'}
