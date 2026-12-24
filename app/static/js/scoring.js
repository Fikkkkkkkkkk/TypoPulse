// Scoring maths, kept free of page elements so it can be tested on its own

const Scoring = {
    // Compare one typed word with its target, letter by letter
    tallyWord(target, typed) {
        let correct = 0;
        const overlap = Math.min(target.length, typed.length);
        for (let i = 0; i < overlap; i++) {
            if (typed[i] === target[i]) correct++;
        }
        return {
            correct,
            incorrect: overlap - correct,
            extra: Math.max(0, typed.length - target.length),
            missed: Math.max(0, target.length - typed.length)
        };
    },

    // Tally a whole test. The first `submitted` words were finished with a space;
    // a word after those is still being typed.
    tallyTest(targets, typedWords, submitted) {
        const total = { correct: 0, incorrect: 0, extra: 0, missed: 0, wordChars: 0, rawChars: 0 };
        typedWords.forEach((typed, i) => {
            const target = targets[i];
            const isSubmitted = i < submitted;
            const space = isSubmitted ? 1 : 0;
            const word = this.tallyWord(target, typed);
            
            total.correct += word.correct;
            total.incorrect += word.incorrect;
            total.extra += word.extra;
            if (isSubmitted) total.missed += word.missed;
            
            total.rawChars += typed.length + space;
            // Speed only counts words with no mistakes in them
            const isClean = isSubmitted ? typed === target : target.startsWith(typed);
            if (isClean) total.wordChars += typed.length + space;
        });
        return total;
    },

    wpm(chars, seconds) {
        return Math.round((chars / 5) / (seconds / 60));
    },

    // Every wrong key press counts, even if it was corrected later
    accuracy(correctKeys, wrongKeys) {
        const total = correctKeys + wrongKeys;
        return total > 0 ? Math.round((correctKeys / total) * 100) : 100;
    },

    // How steady the speed was, from the raw WPM of each second. 100 is perfectly even.
    consistency(speeds) {
        if (speeds.length < 2) return 100;
        const mean = speeds.reduce((a, b) => a + b, 0) / speeds.length;
        if (mean === 0) return 0;
        const variance = speeds.reduce((a, b) => a + (b - mean) ** 2, 0) / speeds.length;
        const cv = Math.sqrt(variance) / mean;
        // Ease uneven results towards 0 instead of cutting them off
        return Math.round(100 * (1 - Math.tanh(cv + cv ** 3 / 3 + cv ** 5 / 5)));
    },

    // Repeat a few words in shuffled rounds until there are `count` of them
    repeatWords(words, count) {
        const result = [];
        while (result.length < count) {
            const round = words.slice();
            for (let i = round.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [round[i], round[j]] = [round[j], round[i]];
            }
            // Avoid the same word twice in a row where two rounds meet
            if (round.length > 1 && round[0] === result[result.length - 1]) round.push(round.shift());
            result.push(...round);
        }
        return result.slice(0, count);
    }
};

if (typeof module !== 'undefined') module.exports = Scoring;
