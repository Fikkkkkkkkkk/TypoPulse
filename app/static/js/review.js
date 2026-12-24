// Word history and replay on the results screen. Uses paintWord() from index.js.

const Review = {
    data: null,
    timer: null,
    position: 0,   // Next entry of the log to show
    elapsed: 0,    // Replay time in milliseconds
    typed: [],

    init() {
        this.historyBtn = document.getElementById('history-btn');
        this.replayBtn = document.getElementById('replay-btn');
        this.historyPanel = document.getElementById('history-panel');
        this.replayPanel = document.getElementById('replay-panel');
        this.toggleBtn = document.getElementById('replay-toggle');
        this.timeEl = document.getElementById('replay-time');
        this.replayWords = document.getElementById('replay-words');

        this.historyBtn.addEventListener('click', () => {
            this.setOpen(this.historyBtn, this.historyPanel, this.historyPanel.classList.contains('hidden'));
        });
        this.replayBtn.addEventListener('click', () => {
            const isOpening = this.replayPanel.classList.contains('hidden');
            this.setOpen(this.replayBtn, this.replayPanel, isOpening);
            if (isOpening) this.restart();
            else this.pause();
        });
        this.toggleBtn.addEventListener('click', () => {
            if (this.timer) this.pause();
            else if (this.position >= this.data.log.length) this.restart();
            else this.play();
        });
    },

    // Take a finished test: { words, typedWords, submitted, wordMs, log }
    load(data) {
        this.stop();
        this.data = data;
        this.renderHistory();
    },

    stop() {
        this.pause();
        this.setOpen(this.historyBtn, this.historyPanel, false);
        this.setOpen(this.replayBtn, this.replayPanel, false);
    },

    setOpen(button, panel, isOpen) {
        panel.classList.toggle('hidden', !isOpen);
        button.setAttribute('aria-expanded', isOpen);
        if (isOpen) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    },

    createWord(target) {
        const wordEl = document.createElement('span');
        wordEl.className = 'review-word';
        for (const char of target) {
            const letter = document.createElement('span');
            letter.className = 'letter';
            letter.textContent = char;
            wordEl.appendChild(letter);
        }
        return wordEl;
    },

    renderHistory() {
        const { words, typedWords, submitted, wordMs } = this.data;
        document.getElementById('history-words').replaceChildren(...typedWords
            .map((typed, i) => {
                if (typed === '') return null; // Not started when the time ran out
                const wordEl = this.createWord(words[i]);
                paintWord(wordEl, words[i], typed, false);
                
                const isWrong = i < submitted ? typed !== words[i] : !words[i].startsWith(typed);
                wordEl.classList.toggle('has-error', isWrong);
                const chars = typed.length + (i < submitted ? 1 : 0);
                const speed = wordMs[i] > 0 ? `${Scoring.wpm(chars, wordMs[i] / 1000)} wpm` : '';
                wordEl.title = [speed, isWrong ? `typed: ${typed}` : ''].filter(Boolean).join(', ');
                return wordEl;
            })
            .filter(Boolean));
    },

    restart() {
        this.pause();
        this.position = 0;
        this.elapsed = 0;
        this.typed = [];
        const lastWord = Math.max(0, ...this.data.log.map(entry => entry[1]));
        this.replayWords.replaceChildren(...this.data.words.slice(0, lastWord + 1).map(word => this.createWord(word)));
        this.play();
    },

    play() {
        let last = performance.now();
        this.timer = setInterval(() => {
            const now = performance.now();
            this.elapsed += now - last;
            last = now;
            this.showUpTo(this.elapsed);
        }, 16);
        this.updateButton();
    },

    pause() {
        clearInterval(this.timer);
        this.timer = null;
        this.updateButton();
    },

    showUpTo(time) {
        const { log, words } = this.data;
        while (this.position < log.length && log[this.position][0] <= time) {
            const [, index, typed] = log[this.position++];
            const previous = index - 1;
            if (previous >= 0 && typed === '') {
                this.replayWords.children[previous].classList.toggle('has-error', this.typed[previous] !== words[previous]);
            }
            const wordEl = this.replayWords.children[index];
            if (!wordEl) continue; // The log ends one past the last word
            this.typed[index] = typed;
            wordEl.classList.remove('has-error');
            paintWord(wordEl, words[index], typed, true);
        }
        this.timeEl.textContent = `${(time / 1000).toFixed(1)}s`;
        if (this.position >= log.length) this.pause();
    },

    updateButton() {
        let label = 'play', icon = 'fa-play';
        if (this.timer) [label, icon] = ['pause', 'fa-pause'];
        else if (this.data && this.position >= this.data.log.length) [label, icon] = ['play again', 'fa-rotate-left'];
        this.toggleBtn.innerHTML = `<i class="fa-solid ${icon}"></i>${label}`;
    }
};

Review.init();
