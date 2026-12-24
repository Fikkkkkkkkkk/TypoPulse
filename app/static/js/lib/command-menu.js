// Searchable list of every action and setting on the test page. Opens with Esc.

const CommandMenu = {
    commands: [],
    matches: [],
    selected: 0,

    init() {
        this.dialog = document.getElementById('command-menu');
        this.search = document.getElementById('command-search');
        this.list = document.getElementById('command-list');

        document.getElementById('open-menu-btn').addEventListener('click', () => this.open());
        document.getElementById('footer-theme').addEventListener('click', (e) => {
            e.preventDefault();
            this.open('theme: ');
        });
        this.search.addEventListener('input', () => this.filter());
        this.search.addEventListener('keydown', (e) => this.handleKey(e));
        this.list.addEventListener('click', (e) => {
            const item = e.target.closest('li[data-index]');
            if (item) this.run(Number(item.dataset.index));
        });
        this.list.addEventListener('mousemove', (e) => {
            const item = e.target.closest('li[data-index]');
            if (item) this.select(Number(item.dataset.index), false);
        });
        // A click on the backdrop lands on the dialog itself
        this.dialog.addEventListener('click', (e) => {
            if (e.target === this.dialog) this.dialog.close();
        });
        this.dialog.addEventListener('close', () => {
            if (!isTestFinished) focusInput();
        });
    },

    isOpen() {
        return this.dialog.open;
    },

    open(query = '') {
        this.commands = this.build();
        this.search.value = query;
        this.dialog.showModal();
        this.search.focus();
        this.filter();
    },

    // Each command is { label, run, active }, where active marks the current choice
    build() {
        const setPref = (key, value) => localStorage.setItem(`typopulse-${key}`, value);
        const pref = (key, fallback) => localStorage.getItem(`typopulse-${key}`) || fallback;
        const onOff = (name, isOn, set) => [true, false].map(value => ({
            label: `${name}: ${value ? 'on' : 'off'}`, active: isOn === value, run: () => set(value)
        }));
        const choices = (name, entries, current, set) => entries.map(([id, text]) => ({
            label: `${name}: ${text}`, active: id === current, run: () => set(id)
        }));

        const commands = [];
        if (isTestFinished) {
            commands.push({ label: 'Next test', run: nextTest }, { label: 'Repeat test', run: repeatTest });
            if (mistypedWords.size > 0) commands.push({ label: 'Practice missed words', run: practiceMissedWords });
        } else {
            commands.push({ label: 'Restart test', run: resetTest });
            if (customText) commands.push({ label: 'Next test', run: nextTest });
        }

        return commands.concat(
            choices('Mode', [...modeBtns].map(b => [b.dataset.mode, b.dataset.mode]), activeMode, setMode),
            choices('Time', [...timeBtns].map(b => [Number(b.dataset.time), `${b.dataset.time} seconds`]),
                activeMode === 'time' ? selectedTime : null, setTimeLimit),
            choices('Words', [...wordLimitBtns].map(b => [Number(b.dataset.words), b.dataset.words]),
                activeMode === 'words' ? selectedWordsLimit : null, setWordLimit),
            onOff('Punctuation', textOptions.punctuation, value => setTextOption('punctuation', value)),
            onOff('Numbers', textOptions.numbers, value => setTextOption('numbers', value)),
            choices('Theme', Object.entries(GLOBAL_THEMES).map(([id, t]) => [id, t.name]), pref('theme', 'pulse'), applyGlobalTheme),
            choices('Font', Object.entries(FONT_FAMILIES).map(([id, f]) => [id, f.name]), pref('font', 'jetbrains-mono'), applyGlobalFont),
            choices('Caret', [['line', 'line'], ['block', 'block'], ['underline', 'underline'], ['off', 'hidden']], settings.caret, applyCaret),
            choices('Word spacing', Object.keys(SPACING_MAP).map(id => [id, id.replace('-', ' ')]), pref('spacing', 'normal'), applyGlobalSpacing),
            onOff('Key sounds', settings.sound, value => {
                settings.sound = value;
                setPref('sound', value);
            }),
            onOff('Keyboard visualizer', visualizerOn, value => {
                visualizerOn = value;
                setPref('key-visualizer', value);
                visualizerEl.classList.toggle('hidden', !value || isTestFinished);
            }),
            Object.entries(window.menuPages).map(([name, url]) => ({
                label: `Go to: ${name}`, run: () => { window.location.href = url; }
            }))
        );
    },

    filter() {
        const terms = this.search.value.toLowerCase().split(/\s+/).filter(Boolean);
        this.matches = this.commands.filter(c => terms.every(term => c.label.toLowerCase().includes(term)));

        this.list.replaceChildren(...this.matches.map((command, i) => {
            const item = document.createElement('li');
            item.id = `command-${i}`;
            item.dataset.index = i;
            item.setAttribute('role', 'option');
            item.append(command.label);
            if (command.active) {
                const mark = document.createElement('span');
                mark.textContent = 'current';
                item.append(mark);
            }
            return item;
        }));
        if (this.matches.length === 0) {
            const empty = document.createElement('li');
            empty.className = 'is-empty';
            empty.textContent = 'No matching commands';
            this.list.append(empty);
        }
        this.select(0);
    },

    select(index, scroll = true) {
        this.selected = index;
        [...this.list.children].forEach((item, i) => item.setAttribute('aria-selected', i === index && this.matches.length > 0));
        const current = this.matches.length > 0 ? this.list.children[index] : null;
        this.search.setAttribute('aria-activedescendant', current ? current.id : '');
        if (current && scroll) current.scrollIntoView({ block: 'nearest' });
    },

    handleKey(e) {
        const count = this.matches.length;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (count > 0) this.select((this.selected + (e.key === 'ArrowDown' ? 1 : count - 1)) % count);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            this.run(this.selected);
        }
    },

    run(index) {
        const command = this.matches[index];
        if (!command) return;
        this.dialog.close();
        command.run();
        updateCaret(); // Fonts and spacing move the letters
    }
};

CommandMenu.init();
