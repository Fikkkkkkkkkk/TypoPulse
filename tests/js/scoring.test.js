// Run with: node --test tests/js/scoring.test.js
const test = require('node:test');
const assert = require('node:assert');
const Scoring = require('../../app/static/js/lib/scoring.js');
const KeyStats = require('../../app/static/js/lib/keystats.js');

test('tallies the letters of one word', () => {
    assert.deepStrictEqual(Scoring.tallyWord('cat', 'cat'), { correct: 3, incorrect: 0, extra: 0, missed: 0 });
    assert.deepStrictEqual(Scoring.tallyWord('cat', 'cot'), { correct: 2, incorrect: 1, extra: 0, missed: 0 });
    assert.deepStrictEqual(Scoring.tallyWord('cat', 'c'), { correct: 1, incorrect: 0, extra: 0, missed: 2 });
    assert.deepStrictEqual(Scoring.tallyWord('cat', 'cats'), { correct: 3, incorrect: 0, extra: 1, missed: 0 });
});

test('speed only counts words without mistakes', () => {
    const tally = Scoring.tallyTest(['cat', 'dog', 'bird'], ['cat', 'dig', 'bi'], 2);
    assert.strictEqual(tally.wordChars, 4 + 0 + 2); // "cat " and the unfinished "bi"
    assert.strictEqual(tally.rawChars, 4 + 4 + 2);
    assert.strictEqual(tally.missed, 0, 'unfinished letters are not missed');
    assert.strictEqual(Scoring.tallyTest(['bird'], ['bx'], 0).wordChars, 0);
});

test('computes speed and accuracy', () => {
    assert.strictEqual(Scoring.wpm(300, 60), 60);
    assert.strictEqual(Scoring.wpm(50, 5.9), 102);
    assert.strictEqual(Scoring.accuracy(99, 1), 99);
    assert.strictEqual(Scoring.accuracy(0, 0), 100);
});

test('consistency drops as speed varies', () => {
    assert.strictEqual(Scoring.consistency([60, 60, 60]), 100);
    assert.strictEqual(Scoring.consistency([60]), 100);
    assert.strictEqual(Scoring.consistency([0, 0]), 0);
    assert.ok(Scoring.consistency([55, 65]) > Scoring.consistency([20, 100]));
});

test('repeats missed words evenly, never twice in a row', () => {
    const words = Scoring.repeatWords(['a', 'b', 'c'], 12);
    assert.strictEqual(words.length, 12);
    for (const w of ['a', 'b', 'c']) assert.strictEqual(words.filter(x => x === w).length, 4);
    words.slice(1).forEach((w, i) => assert.notStrictEqual(w, words[i]));
    assert.deepStrictEqual(Scoring.repeatWords(['a'], 3), ['a', 'a', 'a']);
});

test('ranks mistyped and slow letters as weakest', () => {
    const stats = { a: [20, 0, 2000, 20], q: [10, 5, 1500, 10], z: [10, 0, 4000, 10], x: [1, 1, 900, 1] };
    assert.deepStrictEqual(KeyStats.weakest(stats, 2), ['q', 'z']);
    assert.ok(!KeyStats.weakest(stats).includes('x'), 'too few samples');
    assert.deepStrictEqual(KeyStats.weakest({}), []);
});

test('merging decays older results', () => {
    assert.deepStrictEqual(KeyStats.merge({ a: [10, 0, 100, 10] }, { a: [1, 1, 10, 1] }), { a: [10, 1, 100, 10] });
});
