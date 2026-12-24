// TypoPulse Typing Speed Test Engine

let words = [];
let typedWords = [];
let selectedTime = 30; // Default test duration in seconds
let timeRemaining = 30;
let activeMode = 'time'; // 'time', 'words', 'quote' or 'practice'
let selectedWordsLimit = 25; // Default words limit
const PRACTICE_WORDS = 25;
let textOptions = { punctuation: false, numbers: false };
let quoteSource = '';

// Set while repeating a test or practicing missed words: { kind: 'repeat' | 'missed', words, source }
let customText = null;
const CONFIG_KEY = 'typopulse-test-config';
const FOCUS_WARNING_DELAY_MS = 1000;
let focusWarningTimer = null;
let timerInterval = null;
let currentWordIndex = 0;

// Scoring metrics
let correctKeys = 0;
let wrongKeys = 0; // Includes mistakes corrected later
let mistypedWords = new Set(); // Indexes of words with at least one mistake

// What was typed and when, for the results screen
let replayLog = [];       // [milliseconds, word index, typed text]
let wordMs = [];          // Time spent on each word
let wordEnteredAt = 0;

// State flags
let isTestActive = false;
let isTestFinished = false;

// Tracking statistics second by second for the Chart
let secondStats = [];
let secondsElapsed = 0;
let testStartTime = 0; // performance.now() at the first keystroke
let loadCounter = 0;   // Identifies the latest word request, so older ones are ignored

// Per-letter results for this test: { letter: [hits, misses, totalMs, timed] }
let keyDelta = {};
let lastKeyTime = null;
const MAX_KEY_GAP_MS = 2000; // Longer gaps are pauses, not slow typing
let resultChartInstance = null;
let visualizerOn = false;

// HTML Elements
const typingInput = document.getElementById('typing-input');
const wordsContainer = document.getElementById('words-container');
const wordsList = document.getElementById('words-list');
const caret = document.getElementById('caret');
const countdownDisp = document.getElementById('countdown');

const testCard = document.getElementById('test-card');
const resultsCard = document.getElementById('results-card');
const restartBtn = document.getElementById('restart-btn');
const resultRetryBtn = document.getElementById('result-retry-btn');
const timeBtns = document.querySelectorAll('.time-btn');
const modeBtns = document.querySelectorAll('.mode-btn');
const optionBtns = document.querySelectorAll('.option-btn');
const textOptionsEl = document.getElementById('text-options');
const practiceInfo = document.getElementById('practice-info');
const practiceStatus = document.getElementById('practice-status');
const PRACTICE_NOTE = "practice and repeated tests aren't added to your speed history";
const visualizerEl = document.getElementById('keyboard-visualizer');
const repeatBtn = document.getElementById('repeat-btn');
const missedBtn = document.getElementById('missed-btn');
const timeConfig = document.getElementById('time-config');
const wordsConfig = document.getElementById('words-config');
const wordLimitBtns = document.querySelectorAll('.word-limit-btn');

// Bounding box container for scrolling
const wordsContainerBox = document.getElementById('words-container-box');

let settings = {
    theme: 'carbon',
    caret: 'line',
    sound: false
};

let audioCtx = null;
let lastTypedValLength = 0;

// Initialization
document.addEventListener("DOMContentLoaded", () => {
    settings.caret = localStorage.getItem('typopulse-caret') || 'line';
    settings.sound = localStorage.getItem('typopulse-sound') === 'true';
    applyCaret(settings.caret);
    
    visualizerOn = localStorage.getItem('typopulse-key-visualizer') === 'true';
    
    setupEventListeners();
    const requestedMode = new URLSearchParams(window.location.search).get('mode');
    loadConfig();
    setMode(requestedMode === 'practice' ? 'practice' : activeMode);

});

// Setup input listeners & controls
function setupEventListeners() {
    // Select typing box focus
    wordsContainerBox.addEventListener('click', () => {
        focusInput();
    });

    // Capture typing inputs
    typingInput.addEventListener('input', handleTyping);
    typingInput.addEventListener('keydown', handleSpecialKeys);

    // Listen for global preferences events from the header modal
    window.addEventListener('caret-changed', (e) => {
        applyCaret(e.detail);
    });
    window.addEventListener('sound-changed', (e) => {
        settings.sound = e.detail;
    });

    // Mode button switches
    modeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (isTestActive) return; // Prevent switching mid-test
            setMode(btn.dataset.mode);
        });
    });

    // Punctuation and numbers toggles
    optionBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (isTestActive) return;
            setTextOption(btn.dataset.option, !textOptions[btn.dataset.option]);
        });
    });

    timeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (isTestActive) return;
            setTimeLimit(Number(btn.dataset.time));
        });
    });

    wordLimitBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (isTestActive) return;
            setWordLimit(Number(btn.dataset.words));
        });
    });

    // Restart keeps a repeated test's words; "next" always loads new ones
    restartBtn.addEventListener('click', resetTest);
    resultRetryBtn.addEventListener('click', nextTest);
    repeatBtn.addEventListener('click', repeatTest);
    missedBtn.addEventListener('click', practiceMissedWords);

    // Warn when typing would go nowhere because the test lost focus
    typingInput.addEventListener('focus', hideFocusWarning);
    typingInput.addEventListener('blur', () => {
        clearTimeout(focusWarningTimer);
        focusWarningTimer = setTimeout(showFocusWarning, FOCUS_WARNING_DELAY_MS);
    });

    // Window resize - recalculate caret placement and slider positions
    window.addEventListener('resize', () => {
        const activeWord = document.querySelector('.word.active');
        if (activeWord) handleLineScrolling(activeWord);
        updateCaret();
    });

    document.addEventListener('keydown', (e) => {
        if (CommandMenu.isOpen()) return;
        
        if (e.key === 'Escape') {
            e.preventDefault();
            CommandMenu.open();
        } else if (e.key === 'Tab') {
            // Tab jumps to the main button first; from there it moves on as usual
            const mainBtn = isTestFinished ? resultRetryBtn : restartBtn;
            const area = isTestFinished ? resultsCard : restartBtn;
            if (!e.shiftKey && !area.contains(document.activeElement)) {
                e.preventDefault();
                mainBtn.focus();
            }
        } else {
            refocusOnKey(e);
        }
    });

    // Keystroke Visualizer Press Effects
    window.addEventListener('keydown', (e) => {
        if (!visualizerOn) return;
        const key = e.key.toLowerCase();
        const keyCap = document.querySelector(`.key-cap[data-key="${key === 'spacebar' || key === ' ' ? ' ' : key}"]`);
        if (keyCap) {
            keyCap.classList.add('key-pressed');
        }
    });

    window.addEventListener('keyup', (e) => {
        if (!visualizerOn) return;
        const key = e.key.toLowerCase();
        const keyCap = document.querySelector(`.key-cap[data-key="${key === 'spacebar' || key === ' ' ? ' ' : key}"]`);
        if (keyCap) {
            keyCap.classList.remove('key-pressed');
        }
    });
}

// Mark the one button in a group that is selected
function selectButton(buttons, isSelected) {
    buttons.forEach(btn => btn.setAttribute('aria-pressed', isSelected(btn)));
}

// Show the current settings in the toolbar, remember them, and load a new test
function applyConfig() {
    selectButton(modeBtns, btn => btn.dataset.mode === activeMode);
    selectButton(timeBtns, btn => Number(btn.dataset.time) === selectedTime);
    selectButton(wordLimitBtns, btn => Number(btn.dataset.words) === selectedWordsLimit);
    optionBtns.forEach(btn => btn.setAttribute('aria-pressed', textOptions[btn.dataset.option]));
    
    const hasOptions = activeMode === 'time' || activeMode === 'words';
    timeConfig.classList.toggle('hidden', activeMode !== 'time');
    wordsConfig.classList.toggle('hidden', activeMode !== 'words');
    textOptionsEl.classList.toggle('hidden', !hasOptions);
    
    localStorage.setItem(CONFIG_KEY, JSON.stringify({
        mode: activeMode, time: selectedTime, words: selectedWordsLimit, ...textOptions
    }));
    
    nextTest();
}

// Restore the last used settings, ignoring anything that is no longer valid
function loadConfig() {
    let saved;
    try {
        saved = JSON.parse(localStorage.getItem(CONFIG_KEY)) || {};
    } catch (err) {
        return;
    }
    const isOption = (buttons, name, value) => [...buttons].some(btn => btn.dataset[name] === String(value));
    if (isOption(modeBtns, 'mode', saved.mode)) activeMode = saved.mode;
    if (isOption(timeBtns, 'time', saved.time)) selectedTime = Number(saved.time);
    if (isOption(wordLimitBtns, 'words', saved.words)) selectedWordsLimit = Number(saved.words);
    textOptions.punctuation = saved.punctuation === true;
    textOptions.numbers = saved.numbers === true;
}

function setMode(mode) {
    activeMode = mode;
    applyConfig();
}

function setTimeLimit(seconds) {
    activeMode = 'time';
    selectedTime = seconds;
    applyConfig();
}

function setWordLimit(count) {
    activeMode = 'words';
    selectedWordsLimit = count;
    applyConfig();
}

function setTextOption(option, isOn) {
    textOptions[option] = isOn;
    if (activeMode !== 'time' && activeMode !== 'words') activeMode = 'time';
    applyConfig();
}

// True when the test ends on a timer rather than on its last word
function isTimed() {
    return activeMode === 'time' && !(customText && customText.kind === 'missed');
}

// Practice and repeated text would skew the stats, so only fresh tests are saved
function isSavedTest() {
    return activeMode !== 'practice' && !customText;
}

function nextTest() {
    customText = null;
    resetTest();
}

function repeatTest() {
    customText = { kind: 'repeat', words: words.slice(), source: quoteSource };
    resetTest();
}

function getMissedWords() {
    return [...new Set([...mistypedWords].map(i => words[i]))];
}

function practiceMissedWords() {
    const missed = getMissedWords();
    if (missed.length === 0) return;
    const count = Math.min(50, Math.max(10, missed.length * 3));
    customText = { kind: 'missed', words: Scoring.repeatWords(missed, count), source: '' };
    resetTest();
}

function showFocusWarning() {
    if (isTestFinished || typingInput.disabled || CommandMenu.isOpen()) return;
    if (document.activeElement === typingInput && document.hasFocus()) return;
    wordsContainer.classList.add('out-of-focus');
}

function hideFocusWarning() {
    clearTimeout(focusWarningTimer);
    wordsContainer.classList.remove('out-of-focus');
}

// Return to the test when a key is pressed elsewhere on the page
function refocusOnKey(e) {
    const el = document.activeElement;
    if (isTestFinished || typingInput.disabled || el === typingInput) return;
    if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' && el.matches('button, a')) return; // Space presses the button
    
    // The first key only wakes the test, so it can't cause a typo
    if (wordsContainer.classList.contains('out-of-focus')) e.preventDefault();
    focusInput();
}

function applyCaret(caretStyle) {
    // Reset all shapes classes
    caret.classList.remove('caret-block', 'caret-underline');
    
    if (caretStyle === 'block') {
        caret.classList.add('caret-block');
    } else if (caretStyle === 'underline') {
        caret.classList.add('caret-underline');
    }
    
    settings.caret = caretStyle;
    localStorage.setItem('typopulse-caret', caretStyle);
    updateCaret(); // Recalculate size and positions
}

// Audio Click Synth Engine (Web Audio APIs)
function playKeySound(isError = false, isBackspace = false) {
    if (!settings.sound) return;
    
    try {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
        
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        if (isError) {
            // Low buzz damp thump
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(120, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(10, audioCtx.currentTime + 0.12);
            gainNode.gain.setValueAtTime(0.22, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.12);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.12);
        } else if (isBackspace) {
            // Soft typewriter release click
            osc.type = 'sine';
            osc.frequency.setValueAtTime(750, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(450, audioCtx.currentTime + 0.04);
            gainNode.gain.setValueAtTime(0.05, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.04);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.04);
        } else {
            // High key click pop
            osc.type = 'sine';
            osc.frequency.setValueAtTime(1450, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(850, audioCtx.currentTime + 0.035);
            gainNode.gain.setValueAtTime(0.07, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.035);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.035);
        }
    } catch (e) {
        console.warn("Audio Context playback error:", e);
    }
}

function focusInput() {
    typingInput.focus();
    caret.classList.remove('opacity-0');
    if (!isTestActive) {
        caret.classList.add('blinking');
    }
}

// Fetch JSON, treating an error status as a failure
async function fetchJson(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} returned ${response.status}`);
    return response.json();
}

// Get the text for the current mode. Returns no words if practice has nothing to work on yet.
async function loadTestText() {
    if (customText) {
        return { words: customText.words.slice(), source: customText.source };
    }
    
    if (activeMode === 'quote') {
        const quote = await fetchJson('/api/quote');
        return { words: quote.text.split(' '), source: quote.source };
    }
    
    if (activeMode === 'practice') {
        const stats = await KeyStats.load();
        const weakKeys = KeyStats.weakest(stats);
        if (weakKeys.length === 0) return { words: [], stats, weakKeys };
        const practiceWords = await fetchJson(`/api/words?count=${PRACTICE_WORDS}&focus=${weakKeys.join('')}`);
        return { words: practiceWords, stats, weakKeys };
    }
    
    const params = new URLSearchParams({ count: activeMode === 'time' ? 150 : selectedWordsLimit });
    if (textOptions.punctuation) params.set('punctuation', '1');
    if (textOptions.numbers) params.set('numbers', '1');
    return { words: await fetchJson(`/api/words?${params}`) };
}

// Initial setup of test words
async function initTest() {
    const loadId = ++loadCounter;
    resetStateVariables();
    typingInput.disabled = true; // Prevent key buffering during fetch
    wordsList.innerHTML = '<span class="text-brand-textMuted py-4 font-sans text-sm"><i class="fa-solid fa-spinner animate-spin mr-2"></i>Generating word list...</span>';
    
    try {
        const text = await loadTestText();
        if (loadId !== loadCounter) return; // A newer request has replaced this one
        
        words = text.words;
        quoteSource = text.source || '';
        
        if (text.weakKeys) {
            KeyStats.paint(visualizerEl, text.stats);
            visualizerEl.classList.remove('hidden');
            practiceInfo.textContent = `practicing: ${text.weakKeys.join(' ')}`;
            practiceInfo.classList.toggle('hidden', text.weakKeys.length === 0);
        } else if (customText) {
            practiceInfo.textContent = customText.kind === 'missed' ? 'practicing missed words' : 'repeating the last test';
            practiceInfo.classList.remove('hidden');
        }
        if (words.length === 0) {
            wordsList.innerHTML = '<span class="text-brand-textMuted py-4 font-sans text-sm">Take a time, words or quote test first, so we can find your weak keys.</span>';
            return;
        }
        
        updateCountdown();
        renderWords();
        
        typingInput.disabled = false; // Re-enable typing
        typingInput.value = "";       // Discard any characters logged during loading
        lastTypedValLength = 0;
        
        updateCaret();
        focusInput();                 // Auto-focus input for immediate typing start
    } catch (err) {
        if (loadId !== loadCounter) return;
        console.error("Failed to load words:", err);
        wordsList.innerHTML = '<span class="text-brand-error py-4 font-sans text-sm">Error loading words. Press restart to try again.</span>';
    }
}

// Seconds left in time mode; words left (and seconds used) in every other mode
function updateCountdown() {
    if (isTimed()) {
        countdownDisp.textContent = timeRemaining;
        return;
    }
    const wordsRemaining = Math.max(0, words.length - currentWordIndex);
    countdownDisp.innerHTML = `${wordsRemaining}<span class="text-brand-textMuted ml-2.5" style="font-size: 50%;">${secondsElapsed}s</span>`;
}

// Reset state
function resetTest() {
    clearInterval(timerInterval);
    timerInterval = null;
    
    // Return from the results screen if it is showing
    if (!resultsCard.classList.contains('hidden')) {
        resultsCard.classList.add('hidden');
        testCard.classList.remove('hidden');
        Review.stop();
    }
    
    initTest();
}

function resetStateVariables() {
    document.body.classList.remove('typing-active');
    timeRemaining = isTimed() ? selectedTime : 0;
    currentWordIndex = 0;
    correctKeys = 0;
    wrongKeys = 0;
    mistypedWords = new Set();
    replayLog = [];
    wordMs = [];
    wordEnteredAt = 0;
    isTestActive = false;
    isTestFinished = false;
    secondStats = [];
    typedWords = [];
    secondsElapsed = 0;
    testStartTime = 0;
    keyDelta = {};
    lastKeyTime = null;
    words = [];
    lastTypedValLength = 0;

    practiceInfo.classList.add('hidden');
    KeyStats.clear(visualizerEl);
    visualizerEl.classList.toggle('hidden', !visualizerOn);
    
    typingInput.value = "";
    updateCountdown();
    
    caret.className = "blinking";
    applyCaret(settings.caret); // Reapply current style config
    wordsContainer.scrollTop = 0;
    wordsList.style.transform = "translateY(0)";
    wordsList.style.transition = "none";
}

// Render word blocks to DOM
function renderWords() {
    wordsList.innerHTML = "";
    wordsList.appendChild(caret); // Re-insert globally referenced caret
    words.forEach(appendWord);
}

// Build one word block and add it to the end of the list
function appendWord(wordText, wordIdx) {
    const wordSpan = document.createElement('span');
    wordSpan.className = 'word';
    wordSpan.id = `word-${wordIdx}`;
    if (wordIdx === 0) wordSpan.classList.add('active');
    
    // Wrap every letter in a span
    for (let i = 0; i < wordText.length; i++) {
        const letterSpan = document.createElement('span');
        letterSpan.className = 'letter';
        if (wordIdx === 0 && i === 0) letterSpan.classList.add('active');
        letterSpan.textContent = wordText[i];
        wordSpan.appendChild(letterSpan);
    }
    wordsList.appendChild(wordSpan);
}

// Keep timed tests supplied with words by repeating a random stretch already loaded.
// A whole stretch keeps punctuated sentences readable.
function extendWordsIfNeeded() {
    if (!isTimed() || words.length - currentWordIndex > 50) return;
    
    const start = Math.floor(Math.random() * (words.length - 50));
    words.slice(start, start + 50).forEach(word => {
        words.push(word);
        appendWord(word, words.length - 1);
    });
}

// Position caret relative to letters
function updateCaret() {
    if (isTestFinished || settings.caret === 'off') {
        caret.style.display = 'none';
        return;
    }
    
    caret.style.display = 'block';
    
    const activeWord = document.querySelector('.word.active');
    if (!activeWord) return;
    
    // At the end of a word, sit just after its last letter
    const letters = activeWord.querySelectorAll('.letter');
    const activeLetter = activeWord.querySelector('.letter.active');
    const letter = activeLetter || letters[letters.length - 1];
    if (!letter) return;
    
    const isLine = settings.caret === 'line';
    const left = letter.offsetLeft + (activeLetter ? 0 : letter.offsetWidth);
    const width = activeLetter ? letter.offsetWidth : 8;
    const lineHeight = letter.offsetHeight;
    
    caret.style.left = `${left}px`;
    caret.style.width = isLine ? '2.5px' : `${width}px`;
    if (settings.caret === 'underline') {
        caret.style.top = `${letter.offsetTop + lineHeight * 0.88}px`;
        caret.style.height = '3px';
    } else {
        caret.style.top = `${letter.offsetTop + lineHeight * 0.12}px`;
        caret.style.height = `${lineHeight * 0.76}px`;
    }
}

// Log whether a letter was typed correctly, and how long it took
function recordKey(expected, isCorrect) {
    const now = performance.now();
    const gap = lastKeyTime === null ? null : now - lastKeyTime;
    lastKeyTime = now;
    
    const key = expected.toLowerCase();
    if (key < 'a' || key > 'z') return;
    
    const stat = keyDelta[key] || (keyDelta[key] = [0, 0, 0, 0]);
    stat[isCorrect ? 0 : 1]++;
    if (isCorrect && gap !== null && gap <= MAX_KEY_GAP_MS) {
        stat[2] += Math.round(gap);
        stat[3]++;
    }
}

// Count a key press towards accuracy
function countKey(isCorrect) {
    if (isCorrect) {
        correctKeys++;
    } else {
        wrongKeys++;
        mistypedWords.add(currentWordIndex);
    }
}

function logReplay(wordIdx, typed) {
    replayLog.push([performance.now() - testStartTime, wordIdx, typed]);
}

// Add the time since the last word change to the word being left
function leaveWord() {
    const now = performance.now();
    wordMs[currentWordIndex] = (wordMs[currentWordIndex] || 0) + now - wordEnteredAt;
    wordEnteredAt = now;
}

// Colour a word's letters to match what was typed
function paintWord(wordSpan, target, typed, showCursor) {
    wordSpan.querySelectorAll('.letter.extra').forEach(el => el.remove());
    const letters = wordSpan.querySelectorAll('.letter');
    
    for (let i = 0; i < target.length; i++) {
        let state = '';
        if (i < typed.length) state = typed[i] === target[i] ? ' correct' : ' incorrect';
        else if (i === typed.length && showCursor) state = ' active';
        letters[i].className = `letter${state}`;
    }
    for (const char of typed.slice(target.length)) {
        const extra = document.createElement('span');
        extra.className = 'letter incorrect extra';
        extra.textContent = char;
        wordSpan.appendChild(extra);
    }
}

// Main keystroke routing
function handleTyping(e, isSilent = false) {
    if (isTestFinished) return;
    
    // Start timer on first keystroke
    if (!isTestActive) {
        startTimer();
    }
    
    caret.classList.remove('blinking');
    
    // Phone keyboards put the space in the text instead of sending a key press
    if (typingInput.value.includes(' ')) {
        typingInput.value = typingInput.value.split(' ')[0];
        if (typingInput.value !== '') submitWord();
        return;
    }
    
    const typedVal = typingInput.value;
    const activeWordSpan = document.getElementById(`word-${currentWordIndex}`);
    if (!activeWordSpan) return;
    
    const targetWord = words[currentWordIndex];
    
    // Play keystroke click sounds
    if (!isSilent) {
        const lastCharIdx = typedVal.length - 1;
        if (lastCharIdx >= 0) {
            const isBackspace = typedVal.length < lastTypedValLength;
            if (isBackspace) {
                playKeySound(false, true);
            } else if (lastCharIdx >= targetWord.length) {
                playKeySound(true); // Error: typing beyond word boundary
                countKey(false);
            } else {
                const isCorrect = (typedVal[lastCharIdx] === targetWord[lastCharIdx]);
                recordKey(targetWord[lastCharIdx], isCorrect);
                playKeySound(!isCorrect);
                countKey(isCorrect);
            }
        } else if (typedVal.length < lastTypedValLength) {
            // Backspacing from the first letter of a word back to empty
            playKeySound(false, true);
        }
    }
    lastTypedValLength = typedVal.length;
    
    paintWord(activeWordSpan, targetWord, typedVal, true);
    logReplay(currentWordIndex, typedVal);
    
    updateCaret();
    
    // Without a timer, the test ends when the last word is right.
    // A wrong last word can still be fixed, or accepted with a space.
    if (!isTimed() && currentWordIndex === words.length - 1 && typedVal === targetWord) {
        endTest();
    }
}

function handleSpecialKeys(e) {
    if (isTestFinished) return;
    
    // Jump word on SPACEBAR
    if (e.key === " ") {
        e.preventDefault();
        
        const typedVal = typingInput.value;
        if (typedVal.length === 0) return; // Ignore multiple double spacing
        
        submitWord();
    }
    
    // Go back to previous word on Backspace if current word input is empty
    if (e.key === "Backspace" && typingInput.value === "") {
        e.preventDefault();
        goBackToPreviousWord();
    }
}

// Evaluate typed word and shift indices
function submitWord() {
    const activeWordSpan = document.getElementById(`word-${currentWordIndex}`);
    if (!activeWordSpan) return;
    
    const targetWord = words[currentWordIndex];
    const typedVal = typingInput.value;
    
    // Store exact typed string for freedom mode backspacing
    typedWords[currentWordIndex] = typedVal;
    
    countKey(typedVal === targetWord); // The space is only right after a correct word
    leaveWord();
    lastKeyTime = performance.now(); // Time the next letter from the space bar
    
    if (typedVal !== targetWord) {
        activeWordSpan.classList.add('error-underline');
    }
    
    // Shift Active Word Classes
    activeWordSpan.classList.remove('active');
    
    // Shift to next word
    currentWordIndex++;
    logReplay(currentWordIndex, '');
    extendWordsIfNeeded();
    
    updateCountdown();
    
    const nextWordSpan = document.getElementById(`word-${currentWordIndex}`);
    if (nextWordSpan) {
        nextWordSpan.classList.add('active');
        
        // Mark first character active
        const nextLetters = nextWordSpan.querySelectorAll('.letter');
        if (nextLetters[0]) nextLetters[0].classList.add('active');
        
        typingInput.value = "";
        lastTypedValLength = 0;
        
        // Handle vertical scrolling if next word line moves down
        handleLineScrolling(nextWordSpan);
        
        updateCaret();
    } else {
        // Run out of loaded words
        endTest();
    }
}

// Go back to the previous word for corrections
function goBackToPreviousWord() {
    if (currentWordIndex === 0) return;
    
    const currentWordSpan = document.getElementById(`word-${currentWordIndex}`);
    const prevWordSpan = document.getElementById(`word-${currentWordIndex - 1}`);
    if (!prevWordSpan) return;
    
    // Remove active markers from current word letter spans
    if (currentWordSpan) {
        currentWordSpan.classList.remove('active');
        const activeLetters = currentWordSpan.querySelectorAll('.letter.active');
        activeLetters.forEach(l => l.classList.remove('active'));
    }
    
    leaveWord();
    
    // Decrement active index
    currentWordIndex--;
    
    updateCountdown();
    
    // Retrieve exact typed buffer from typedWords log
    const reconstructedVal = typedWords[currentWordIndex] || "";
    
    // Restore text into keyboard input
    typingInput.value = reconstructedVal;
    lastTypedValLength = reconstructedVal.length;
    
    // Re-active word layout classes
    prevWordSpan.classList.remove('error-underline');
    prevWordSpan.classList.add('active');
    
    // Manually run handleTyping to redraw letter highlights on previous word
    handleTyping(null, true);
    
    // Handle scrolling if we jumped back up to a previous line
    handleLineScrolling(prevWordSpan);
}

// Keep the current line in the middle, with the previous line above it
function handleLineScrolling(wordEl) {
    const firstWord = document.getElementById('word-0');
    const lineHeight = firstWord.offsetHeight + parseFloat(getComputedStyle(firstWord).marginBottom);
    const offset = Math.max(0, wordEl.offsetTop - firstWord.offsetTop - lineHeight);
    wordsList.style.transform = `translateY(-${offset}px)`;
    wordsList.style.transition = 'transform 0.2s ease';
}

// Start test timer
function startTimer() {
    isTestActive = true;
    testStartTime = performance.now();
    wordEnteredAt = testStartTime;
    document.body.classList.add('typing-active');
    
    // Smoothly scroll the typing arena to vertical center of screen after layout fades out
    setTimeout(() => {
        const arenaBox = document.getElementById('words-container-box');
        if (arenaBox) {
            arenaBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, 50);
    
    // Tell the server a test has started
    if (isSavedTest() || activeMode === 'practice') {
        const url = activeMode === 'practice' ? '/api/practice/start' : '/api/test/start';
        fetch(url, {
            method: 'POST',
            headers: { 'X-CSRFToken': window.csrfToken }
        }).catch(err => console.error("Failed to log test start:", err));
    }
    
    timerInterval = setInterval(() => {
        secondsElapsed++;
        
        if (isTimed()) timeRemaining--;
        updateCountdown();
        logSecond(1);
        
        if (isTimed() && timeRemaining <= 0) {
            endTest();
        }
    }, 1000);
}

// Exact time since the first keystroke, in seconds
function getElapsedSeconds() {
    return (performance.now() - testStartTime) / 1000;
}

// Log the last stretch of typing for the chart, usually one second long
function logSecond(length) {
    const previous = secondStats[secondStats.length - 1] || { keys: 0, wrongKeys: 0 };
    const keys = correctKeys + wrongKeys;
    secondStats.push({
        label: `${length === 1 ? secondsElapsed : getElapsedSeconds().toFixed(1)}s`,
        wpm: currentWpm(),
        rawWpm: Scoring.wpm(keys - previous.keys, length),
        errors: wrongKeys - previous.wrongKeys,
        keys,
        wrongKeys
    });
}

// Tally everything typed so far, including the unfinished word
function tallySoFar() {
    const typed = typedWords.slice(0, currentWordIndex);
    if (currentWordIndex < words.length) typed.push(typingInput.value);
    return Scoring.tallyTest(words, typed, currentWordIndex);
}

function currentWpm() {
    // Floor at 1s so the first few keystrokes don't show an absurd speed
    return Scoring.wpm(tallySoFar().wordChars, Math.max(getElapsedSeconds(), 1));
}

// End test, compute final scores, send payload, plot chart
function endTest() {
    const testDuration = isTimed() ? selectedTime : getElapsedSeconds();
    clearInterval(timerInterval);
    
    // Include a leftover part of a second if it is long enough to be meaningful
    const leftover = isTimed() ? 0 : testDuration - secondsElapsed;
    if (leftover >= 0.5 || secondStats.length === 0) logSecond(leftover);
    
    if (currentWordIndex < words.length) {
        typedWords[currentWordIndex] = typingInput.value;
        leaveWord();
    }
    const tally = tallySoFar();
    isTestFinished = true;
    hideFocusWarning();
    document.body.classList.remove('typing-active');
    
    const finalWpm = Scoring.wpm(tally.wordChars, testDuration);
    const finalAccuracy = Scoring.accuracy(correctKeys, wrongKeys);
    const finalRawWpm = Scoring.wpm(tally.rawChars, testDuration);
    const consistency = Scoring.consistency(secondStats.map(s => s.rawWpm));
    
    // Bind stats to dashboard display elements
    document.getElementById('result-wpm').textContent = finalWpm;
    document.getElementById('result-accuracy').textContent = `${finalAccuracy}%`;
    document.getElementById('result-type').textContent = getTestLabel();
    document.getElementById('result-raw-wpm').textContent = finalRawWpm;
    document.getElementById('result-chars-ratio').textContent = `${tally.correct}/${tally.incorrect}/${tally.extra}/${tally.missed}`;
    document.getElementById('result-consistency').textContent = `${consistency}%`;
    document.getElementById('result-time').textContent = isTimed() ? `${testDuration}s` : `${testDuration.toFixed(1)}s`;
    
    // Swap panels
    testCard.classList.add('hidden');
    resultsCard.classList.remove('hidden');

    visualizerEl.classList.add('hidden');
    
    const isSaved = isSavedTest();
    practiceStatus.textContent = PRACTICE_NOTE;
    practiceStatus.classList.toggle('hidden', isSaved);
    document.getElementById('save-status').classList.toggle('hidden', !isSaved);
    missedBtn.classList.toggle('hidden', mistypedWords.size === 0);
    
    Review.load({
        words,
        typedWords: typedWords.slice(0, Math.min(currentWordIndex + 1, words.length)),
        submitted: currentWordIndex,
        wordMs,
        log: replayLog
    });
    
    // Render chart
    renderLiveChart();
    
    KeyStats.save(keyDelta, activeMode === 'practice').then(showPracticeProgress).catch(err => console.error("Failed to save key stats:", err));
    if (isSaved) {
        saveResultToDB(finalWpm, finalAccuracy, Math.max(1, Math.round(testDuration)), getModeId());
    }
}

// Mode name stored with a result, such as time_30 or words_25_punct_num
function getModeId() {
    if (activeMode === 'quote') return 'quote';
    const limit = activeMode === 'time' ? selectedTime : selectedWordsLimit;
    return `${activeMode}_${limit}${textOptions.punctuation ? '_punct' : ''}${textOptions.numbers ? '_num' : ''}`;
}

// Mode name shown on the results screen
function getTestLabel() {
    if (customText && customText.kind === 'missed') return 'missed words';
    if (activeMode === 'quote') return `quote - ${quoteSource}`;
    if (activeMode === 'practice') return 'practice';
    return getModeId().replaceAll('_', ' ');
}

// AJAX post results
// After weak-key practice, show how close today's goal is
function showPracticeProgress(progress) {
    if (!progress || !progress.counted) return;
    const { today, today_goal: goal, streak } = progress;
    const days = `${streak} day streak`;
    practiceStatus.textContent = `daily goal: ${Math.min(today, goal)} of ${goal}${streak > 0 ? ` · ${days}` : ''}`;
    if (today === goal) showToast(`Daily goal reached! ${days}`, 'success');
}

function saveResultToDB(wpm, accuracy, duration, mode) {
    fetch('/api/test/save', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': window.csrfToken
        },
        body: JSON.stringify({
            wpm: wpm,
            accuracy: accuracy,
            duration: duration,
            mode: mode
        })
    })
    .then(res => res.json())
    .then(data => {
        console.log("Save status:", data.message);
        if (data.status === 'guest_mode') {
            if (typeof window.showToast === 'function') {
                window.showToast(data.message, 'info');
            }
        } else if (data.status === 'success') {
            if (typeof window.showToast === 'function') {
                window.showToast(data.message, 'success');
            }
        } else {
            if (typeof window.showToast === 'function') {
                window.showToast(data.message || 'An error occurred.', 'error');
            }
        }
    })
    .catch(err => {
        console.error("Save error:", err);
        if (typeof window.showToast === 'function') {
            window.showToast('Network error. Unable to connect to server.', 'error');
        }
    });
}

// Generate the beautiful local results line chart
function renderLiveChart() {
    const ctx = document.getElementById('liveTestChart').getContext('2d');
    
    // Destroy previous instance
    if (resultChartInstance) {
        resultChartInstance.destroy();
    }
    
    const labels = secondStats.map(s => s.label);
    const wpmData = secondStats.map(s => s.wpm);
    const rawWpmData = secondStats.map(s => s.rawWpm);
    const errorData = secondStats.map(s => s.errors);
    
    // Retrieve colors dynamically from document styling variables
    const style = getComputedStyle(document.documentElement);
    const accentColor = style.getPropertyValue('--color-accent').trim() || '#e2b714';
    const mutedColor = style.getPropertyValue('--color-muted').trim() || '#646669';
    const errorColor = style.getPropertyValue('--color-error').trim() || '#ca4754';
    
    resultChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Errors',
                    data: errorData,
                    borderColor: errorColor,
                    backgroundColor: errorColor,
                    pointBackgroundColor: errorColor,
                    pointBorderColor: errorColor,
                    pointRadius: 3.5,
                    pointHoverRadius: 5.5,
                    showLine: false, // Scatter style points only
                    yAxisID: 'yErrors'
                },
                {
                    label: 'Raw WPM',
                    data: rawWpmData,
                    borderColor: mutedColor,
                    borderWidth: 1.5,
                    borderDash: [3, 3],
                    pointBackgroundColor: 'transparent',
                    pointBorderColor: 'transparent',
                    pointRadius: 0,
                    fill: false,
                    tension: 0.35,
                    yAxisID: 'y'
                },
                {
                    label: 'WPM',
                    data: wpmData,
                    borderColor: accentColor,
                    borderWidth: 3,
                    pointBackgroundColor: accentColor,
                    pointBorderColor: '#ffffff',
                    pointRadius: 2,
                    fill: true,
                    backgroundColor: 'rgba(255, 255, 255, 0.01)', // soft fill
                    tension: 0.35,
                    yAxisID: 'y'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { 
                    display: true,
                    position: 'top',
                    labels: {
                        color: mutedColor,
                        font: { family: 'Outfit', size: 10 }
                    }
                },
                tooltip: {
                    padding: 8,
                    bodyFont: { family: 'Outfit' },
                    titleFont: { family: 'Outfit' }
                }
            },
            scales: {
                x: {
                    grid: { color: 'rgba(255, 255, 255, 0.01)' },
                    ticks: { color: mutedColor, font: { family: 'JetBrains Mono', size: 9 } }
                },
                y: {
                    grid: { color: 'rgba(255, 255, 255, 0.02)' },
                    ticks: { color: mutedColor, font: { family: 'JetBrains Mono', size: 9 } },
                    title: { display: true, text: 'Words Per Minute', color: mutedColor, font: { family: 'Outfit', size: 10 } }
                },
                yErrors: {
                    position: 'right',
                    grid: { drawOnChartArea: false }, // don't draw grid lines for errors scale
                    ticks: { 
                        color: errorColor, 
                        font: { family: 'JetBrains Mono', size: 9 },
                        stepSize: 1,
                        precision: 0
                    },
                    title: { display: true, text: 'Errors', color: errorColor, font: { family: 'Outfit', size: 10 } },
                    min: 0,
                    suggestedMax: 5
                }
            }
        }
    });
}
