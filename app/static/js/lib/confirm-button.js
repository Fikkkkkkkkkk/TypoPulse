// A button for actions that can't be undone: click, wait 5 seconds, then click again within 3.
// `onConfirm` runs after the second click and may return a promise.
function setUpConfirmButton(form, onConfirm) {
    const STATES = ['waiting', 'confirm-ready', 'too-late'];
    const button = form.querySelector('button');
    const label = button.querySelector('.btn-text');
    const initialText = label.textContent;
    let state = 'idle';
    let timer = null;     // Moves to the next state
    let fadeTimer = null; // Swaps the label while it is faded out

    function setState(next) {
        clearInterval(timer);
        state = next;
        button.classList.remove(...STATES);
        if (STATES.includes(next)) button.classList.add(next);
    }

    function fadeTo(text) {
        clearTimeout(fadeTimer);
        label.classList.replace('fade-in', 'fade-out') || label.classList.add('fade-out');
        fadeTimer = setTimeout(() => {
            label.textContent = text;
            label.classList.replace('fade-out', 'fade-in');
        }, 200);
    }

    function countDown(seconds, text, next) {
        fadeTo(`${text} ${seconds}s`);
        timer = setInterval(() => {
            seconds--;
            if (seconds > 0) label.textContent = `${text} ${seconds}s`;
            else next();
        }, 1000);
    }

    function reset() {
        setState('idle');
        fadeTo(initialText);
    }

    function wait() {
        setState('waiting');
        countDown(5, 'Wait...', askAgain);
    }

    function askAgain() {
        setState('confirm-ready');
        countDown(3, 'Are you sure? Click again!', () => {
            setState('too-late');
            fadeTo('Too late! Resetting...');
            timer = setTimeout(reset, 2000);
        });
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (state === 'idle') {
            wait();
        } else if (state === 'confirm-ready') {
            setState('running');
            clearTimeout(fadeTimer);
            button.disabled = true;
            label.textContent = 'Processing...';
            try {
                await onConfirm();
            } finally {
                button.disabled = false;
                reset();
            }
        }
    });

    // Clicking anywhere else cancels
    document.addEventListener('click', (e) => {
        if (!form.contains(e.target) && ['waiting', 'confirm-ready'].includes(state)) reset();
    });
}
