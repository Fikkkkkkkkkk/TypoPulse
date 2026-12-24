document.addEventListener("DOMContentLoaded", () => {
    // Option Pill Button groups
    const themesGrid = document.getElementById('themes-grid');
    const caretButtons = document.querySelectorAll('.caret-pill');
    const soundButtons = document.querySelectorAll('.sound-pill');
    const spacingButtons = document.querySelectorAll('.spacing-pill');
    const visualizerButtons = document.querySelectorAll('.visualizer-pill');
    const caretPreviewCursor = document.getElementById('caret-preview-cursor');
    
    let audioCtx = null;

    // Load configs
    const currentTheme = localStorage.getItem('typopulse-theme') || 'pulse';
    let currentCaret = localStorage.getItem('typopulse-caret') || 'line';
    const currentFont = localStorage.getItem('typopulse-font') || 'jetbrains-mono';
    let currentSpacing = localStorage.getItem('typopulse-spacing') || 'normal';
    const soundOn = localStorage.getItem('typopulse-sound') === 'true';
    const visualizerOn = localStorage.getItem('typopulse-key-visualizer') === 'true';

    // Styling classes constants
    const inactiveClasses = "bg-white/5 border-white/5 text-brand-textMuted hover:bg-white/10 hover:text-white";
    const activeClasses = "bg-brand-accent/15 border-brand-accent/35 text-brand-accent";

    // Dynamically Generate Theme buttons in the grid
    function renderThemesList() {
        themesGrid.innerHTML = '';
        
        // GLOBAL_THEMES is declared globally in base.html
        Object.keys(GLOBAL_THEMES).forEach(themeId => {
            const theme = GLOBAL_THEMES[themeId];
            
            const btn = document.createElement('button');
            btn.className = "px-3 py-3.5 rounded-xl text-left text-xs font-semibold border transition-all cursor-pointer truncate flex items-center justify-between group";
            btn.title = theme.name;
            
            // Color indicator dot
            btn.innerHTML = `
                <span class="truncate">${theme.name}</span>
                <span class="w-2.5 h-2.5 rounded-full flex-shrink-0 ml-1.5 border border-white/10 shadow" style="background-color: ${theme.accent}"></span>
            `;
            
            // Highlight active theme
            if (themeId === localStorage.getItem('typopulse-theme')) {
                activeClasses.split(' ').forEach(c => btn.classList.add(c));
            } else {
                inactiveClasses.split(' ').forEach(c => btn.classList.add(c));
            }
            
            btn.addEventListener('click', () => {
                if (typeof applyGlobalTheme === 'function') {
                    applyGlobalTheme(themeId);
                }
                
                // Clear other theme highlights
                const allThemeButtons = themesGrid.querySelectorAll('button');
                allThemeButtons.forEach(b => {
                    b.className = "px-3 py-3.5 rounded-xl text-left text-xs font-semibold border transition-all cursor-pointer truncate flex items-center justify-between group";
                    inactiveClasses.split(' ').forEach(c => b.classList.add(c));
                });
                
                // Set active highlight
                activeClasses.split(' ').forEach(c => btn.classList.add(c));
                
                // Force caret preview color & shadows update instantly on theme switch
                setTimeout(() => {
                    updateCaretPreview(currentCaret);
                }, 50);
            });
            
            themesGrid.appendChild(btn);
        });
    }

    // Dynamically Generate Font buttons in the grid
    function renderFontsList() {
        const fontsGrid = document.getElementById('fonts-grid');
        if (!fontsGrid) return;
        fontsGrid.innerHTML = '';
        
        Object.keys(FONT_FAMILIES).forEach(fontId => {
            const font = FONT_FAMILIES[fontId];
            
            const btn = document.createElement('button');
            btn.className = "font-pill px-3 py-3 rounded-xl text-left text-xs font-semibold border transition-all cursor-pointer truncate";
            btn.title = font.name;
            btn.textContent = font.name;
            btn.dataset.font = fontId;
            btn.style.fontFamily = font.family;
            
            // Highlight active font
            if (fontId === localStorage.getItem('typopulse-font')) {
                activeClasses.split(' ').forEach(c => btn.classList.add(c));
            } else {
                inactiveClasses.split(' ').forEach(c => btn.classList.add(c));
            }
            
            btn.addEventListener('click', () => {
                if (typeof applyGlobalFont === 'function') {
                    applyGlobalFont(fontId);
                } else {
                    localStorage.setItem('typopulse-font', fontId);
                }
                
                // Clear other font highlights
                const allFontButtons = fontsGrid.querySelectorAll('.font-pill');
                allFontButtons.forEach(b => {
                    b.className = "font-pill px-3 py-3 rounded-xl text-left text-xs font-semibold border transition-all cursor-pointer truncate";
                    b.style.fontFamily = FONT_FAMILIES[b.dataset.font].family;
                    inactiveClasses.split(' ').forEach(c => b.classList.add(c));
                });
                
                // Set active highlight
                btn.className = "font-pill px-3 py-3 rounded-xl text-left text-xs font-semibold border transition-all cursor-pointer truncate";
                btn.style.fontFamily = font.family;
                activeClasses.split(' ').forEach(c => btn.classList.add(c));
                
                // Update header preview label style
                const fontPreviewEl = document.getElementById('font-preview-text-el');
                if (fontPreviewEl) {
                    fontPreviewEl.style.fontFamily = font.family;
                }
                const caretPreviewTextEl = document.getElementById('caret-preview-text-el');
                if (caretPreviewTextEl) {
                    caretPreviewTextEl.style.fontFamily = font.family;
                }
                
                // Re-evaluate caret positions once letter sizing has shifted (50ms timeout)
                setTimeout(() => {
                    updateCaretPreview(currentCaret);
                }, 50);
            });
            
            fontsGrid.appendChild(btn);
        });
    }

    // Render themes and fonts grid on load
    renderThemesList();
    renderFontsList();

    // Option click handlers
    caretButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const caretVal = btn.dataset.caret;
            localStorage.setItem('typopulse-caret', caretVal);
            setActivePill(caretButtons, caretVal, 'caret');
            
            currentCaret = caretVal;
            updateCaretPreview(caretVal);
        });
    });

    // Initialize button highlights on load
    setActivePill(caretButtons, currentCaret, 'caret');
    setActivePill(soundButtons, soundOn.toString(), 'sound');
    setActivePill(spacingButtons, currentSpacing, 'spacing');
    setActivePill(visualizerButtons, visualizerOn.toString(), 'visualizer');
    updateSpacingPreview(currentSpacing);

    // Keystroke visualizer toggle click listener
    visualizerButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const visualizerVal = btn.dataset.visualizer === 'true';
            localStorage.setItem('typopulse-key-visualizer', visualizerVal);
            setActivePill(visualizerButtons, visualizerVal.toString(), 'visualizer');
        });
    });

    soundButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const soundVal = btn.dataset.sound === 'true';
            localStorage.setItem('typopulse-sound', soundVal);
            setActivePill(soundButtons, soundVal.toString(), 'sound');
            
            if (soundVal) {
                playTestSound();
            }
        });
    });

    spacingButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const spacingVal = btn.dataset.spacing;
            if (typeof applyGlobalSpacing === 'function') {
                applyGlobalSpacing(spacingVal);
            } else {
                localStorage.setItem('typopulse-spacing', spacingVal);
            }
            setActivePill(spacingButtons, spacingVal, 'spacing');
            
            currentSpacing = spacingVal;
            updateSpacingPreview(spacingVal);
        });
    });

    // Forced cooling-off confirmation logic for danger zone buttons (local storage reset)
    const dangerForms = document.querySelectorAll('#danger-section form');
    dangerForms.forEach(form => {
        const button = form.querySelector('button');
        const span = button.querySelector('.btn-text');
        const initialText = span.textContent;
        const confirmText = button.dataset.confirmText || "Are you sure? Click again!";
        const waitTextPrefix = button.dataset.waitText || "Wait...";
        
        let isWaiting = false;
        let isReady = false;
        let countdownInterval = null;
        let readyInterval = null;
        let readyTimeout = null;
        
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            
            if (!isWaiting && !isReady) {
                // First click: Start cooling period
                isWaiting = true;
                button.classList.add('waiting');
                
                let secondsLeft = 5;
                
                // Animate text out and in
                span.classList.add('fade-out');
                setTimeout(() => {
                    span.textContent = `${waitTextPrefix} ${secondsLeft}s`;
                    span.classList.remove('fade-out');
                    span.classList.add('fade-in');
                }, 200);
                
                // Countdown interval
                countdownInterval = setInterval(() => {
                    secondsLeft--;
                    if (secondsLeft > 0) {
                        span.textContent = `${waitTextPrefix} ${secondsLeft}s`;
                    } else {
                        clearInterval(countdownInterval);
                        isWaiting = false;
                        isReady = true;
                        button.classList.remove('waiting');
                        button.classList.add('confirm-ready');
                        
                        let confirmSecondsLeft = 3;
                        
                        // Change text to the second click action with countdown
                        span.classList.remove('fade-in');
                        span.classList.add('fade-out');
                        setTimeout(() => {
                            span.textContent = `${confirmText} (${confirmSecondsLeft}s)`;
                            span.classList.remove('fade-out');
                            span.classList.add('fade-in');
                        }, 200);
                        
                        // 3-second countdown interval
                        readyInterval = setInterval(() => {
                            confirmSecondsLeft--;
                            if (confirmSecondsLeft > 0) {
                                span.textContent = `${confirmText} (${confirmSecondsLeft}s)`;
                            } else {
                                clearInterval(readyInterval);
                            }
                        }, 1000);
                        
                        // 3-second expiration timeout
                        readyTimeout = setTimeout(() => {
                            isReady = false;
                            button.classList.remove('confirm-ready');
                            button.classList.add('too-late');
                            
                            // Animate "Too late!" text
                            span.classList.remove('fade-in');
                            span.classList.add('fade-out');
                            setTimeout(() => {
                                span.textContent = "Too late! Resetting...";
                                span.classList.remove('fade-out');
                                span.classList.add('fade-in');
                            }, 200);
                            
                            // Revert to initial state after 2 seconds
                            setTimeout(() => {
                                button.classList.remove('too-late');
                                resetButton();
                            }, 2000);
                        }, 3000);
                    }
                }, 1000);
            } else if (isWaiting) {
                e.preventDefault();
            } else if (isReady) {
                // Second click: Confirm reset action
                if (readyInterval) clearInterval(readyInterval);
                if (readyTimeout) clearTimeout(readyTimeout);
                
                button.disabled = true;
                button.classList.remove('confirm-ready');
                span.textContent = "Resetting...";
                
                // Clear local storage preferences
                localStorage.removeItem('typopulse-theme');
                localStorage.removeItem('typopulse-caret');
                localStorage.removeItem('typopulse-font');
                localStorage.removeItem('typopulse-sound');
                localStorage.removeItem('typopulse-spacing');
                localStorage.removeItem('typopulse-key-visualizer');
                localStorage.removeItem('typopulse-test-config');
                
                // Reload page after a brief delay
                setTimeout(() => {
                    window.location.reload();
                }, 500);
            }
        });
        
        // Reset if user clicks anywhere else
        document.addEventListener('click', (event) => {
            if (!form.contains(event.target) && (isWaiting || isReady)) {
                resetButton();
            }
        });
        
        function resetButton() {
            isWaiting = false;
            isReady = false;
            if (countdownInterval) {
                clearInterval(countdownInterval);
                countdownInterval = null;
            }
            if (readyInterval) {
                clearInterval(readyInterval);
                readyInterval = null;
            }
            if (readyTimeout) {
                clearTimeout(readyTimeout);
                readyTimeout = null;
            }
            button.classList.remove('waiting', 'confirm-ready', 'too-late');
            span.classList.remove('fade-in');
            span.classList.add('fade-out');
            
            setTimeout(() => {
                span.textContent = initialText;
                span.classList.remove('fade-out');
                span.classList.add('fade-in');
            }, 200);
        }
    });

    // Set active/inactive Tailwind classes dynamically
    function setActivePill(buttonGroup, activeValue, type) {
        buttonGroup.forEach(btn => {
            const dataVal = type === 'caret' ? btn.dataset.caret : (type === 'sound' ? btn.dataset.sound : (type === 'font' ? btn.dataset.font : (type === 'visualizer' ? btn.dataset.visualizer : btn.dataset.spacing)));
            
            if (dataVal === activeValue) {
                btn.className = btn.className.split(' ').filter(c => !inactiveClasses.split(' ').includes(c)).join(' ');
                activeClasses.split(' ').forEach(c => btn.classList.add(c));
            } else {
                btn.className = btn.className.split(' ').filter(c => !activeClasses.split(' ').includes(c)).join(' ');
                inactiveClasses.split(' ').forEach(c => btn.classList.add(c));
            }
        });
    }

    // Caret style row preview calculations
    function updateCaretPreview(caretStyle) {
        const activeLetter = document.querySelector('.caret-preview-letter:nth-child(2)'); // letter 'a'
        if (!caretPreviewCursor || !activeLetter) return;
        
        // Clean shape categories
        caretPreviewCursor.classList.remove('caret-block', 'caret-underline');
        
        const charHeight = activeLetter.offsetHeight || 20;
        
        if (caretStyle === 'off') {
            caretPreviewCursor.style.display = 'none';
            return;
        }
        caretPreviewCursor.style.display = 'block';
        
        if (caretStyle === 'block') {
            caretPreviewCursor.classList.add('caret-block');
            caretPreviewCursor.style.width = `${activeLetter.offsetWidth}px`;
            caretPreviewCursor.style.height = `${charHeight}px`;
            caretPreviewCursor.style.transform = 'none';
            caretPreviewCursor.style.backgroundColor = 'var(--color-accent)';
            caretPreviewCursor.style.boxShadow = 'none';
        } else if (caretStyle === 'underline') {
            caretPreviewCursor.classList.add('caret-underline');
            caretPreviewCursor.style.width = `${activeLetter.offsetWidth}px`;
            caretPreviewCursor.style.height = '3px';
            caretPreviewCursor.style.transform = `translateY(${charHeight - 3}px)`;
            caretPreviewCursor.style.backgroundColor = 'var(--color-accent)';
        } else { // line
            caretPreviewCursor.style.width = '2px';
            caretPreviewCursor.style.height = `${charHeight}px`;
            caretPreviewCursor.style.transform = 'none';
            caretPreviewCursor.style.backgroundColor = 'var(--color-accent)';
            caretPreviewCursor.style.boxShadow = 'none';
        }
        
        caretPreviewCursor.style.left = `${activeLetter.offsetLeft}px`;
        caretPreviewCursor.style.top = `${activeLetter.offsetTop}px`;
    }

    // Live Preview spacing gap visualizer
    function updateSpacingPreview(spacingId) {
        const previewGap = document.getElementById('spacing-preview-gap');
        if (!previewGap) return;
        
        if (spacingId === 'compact') {
            previewGap.style.width = '4px';
            previewGap.style.margin = '0 2px';
        } else if (spacingId === 'normal') {
            previewGap.style.width = '8px';
            previewGap.style.margin = '0 4px';
        } else if (spacingId === 'wide') {
            previewGap.style.width = '12px';
            previewGap.style.margin = '0 6px';
        } else if (spacingId === 'extra-wide') {
            previewGap.style.width = '16px';
            previewGap.style.margin = '0 8px';
        }
    }

    // Initialize preview caret position on page load (150ms layout timeout)
    setTimeout(() => {
        updateCaretPreview(currentCaret);
    }, 150);

    // Mechanical click audio feedback preview
    function playTestSound() {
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
            
            osc.type = 'sine';
            osc.frequency.setValueAtTime(1450, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(850, audioCtx.currentTime + 0.04);
            gainNode.gain.setValueAtTime(0.06, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.04);
            
            osc.start();
            osc.stop(audioCtx.currentTime + 0.04);
        } catch(e) {}
    }

    // Global Esc shortcut key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            window.location.href = window.settingsConfig.indexUrl;
        }
    });
});
