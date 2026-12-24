// Stats page: weak keys, the daily practice goal and each letter's progress

const Practice = {
    history: {},
    chart: null,

    async init() {
        this.keyboard = document.getElementById('weak-keys-keyboard');
        if (!this.keyboard) return; // No tests yet
        const summary = document.getElementById('weak-keys-summary');
        try {
            const [stats, progress] = await Promise.all([
                KeyStats.load(),
                this.request(`/api/practice?day=${KeyStats.today()}`)
            ]);
            this.history = progress.keys;
            this.showGoal(progress);
            
            KeyStats.paint(this.keyboard, stats);
            const weak = KeyStats.weakest(stats);
            summary.textContent = weak.length > 0
                ? `Your weakest letters: ${weak.join(' ')}. Pick any letter to see its progress.`
                : 'Take a test and your weakest letters will show up here.';
            
            this.bindKeys();
            this.showLetter(weak.find(key => this.history[key]) || Object.keys(this.history)[0] || weak[0] || 'e');
        } catch (err) {
            console.error('Failed to load practice stats:', err);
            summary.textContent = 'Could not load your practice stats. Refresh to try again.';
        }
        document.querySelectorAll('.goal-btn').forEach(btn => {
            btn.addEventListener('click', () => this.setGoal(Number(btn.dataset.goal)));
        });
    },

    async request(url, options) {
        const response = await fetch(url, options);
        if (!response.ok) throw new Error(`${url} returned ${response.status}`);
        return response.json();
    },

    async setGoal(goal) {
        try {
            this.showGoal(await this.request('/api/practice/goal', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': window.csrfToken },
                body: JSON.stringify({ goal, day: KeyStats.today() })
            }));
        } catch (err) {
            console.error('Failed to save goal:', err);
            showToast('Could not save your goal. Please try again.', 'error');
        }
    },

    showGoal({ goal, today_goal: todayGoal, today, streak, best_streak: best }) {
        const days = n => `${n} ${n === 1 ? 'day' : 'days'}`;
        const isMet = today >= todayGoal;
        document.getElementById('goal-text').textContent = `Today's practice: ${today} of ${todayGoal}`;
        document.getElementById('goal-fill').style.width = `${Math.min(today / todayGoal, 1) * 100}%`;
        const track = document.querySelector('.goal-track');
        track.setAttribute('aria-valuemax', todayGoal);
        track.setAttribute('aria-valuenow', Math.min(today, todayGoal));
        
        let note = `${todayGoal - today} more to ${streak > 0 ? 'keep your streak' : 'start a streak'}`;
        if (isMet) note = goal === todayGoal ? 'Goal reached. Nice work!' : `Goal reached. Your new goal of ${goal} starts tomorrow.`;
        document.getElementById('goal-note').textContent = note;
        
        document.getElementById('streak-text').textContent = `${streak} day streak`;
        document.getElementById('best-streak').textContent = `Best: ${days(best)}`;
        document.getElementById('streak-icon').classList.toggle('is-lit', streak > 0);
        document.querySelectorAll('.goal-btn').forEach(btn => {
            btn.setAttribute('aria-pressed', Number(btn.dataset.goal) === goal);
        });
    },

    // Turn the letters on the keyboard picture into buttons
    bindKeys() {
        this.keyboard.querySelectorAll('.key-cap').forEach(cap => {
            const key = cap.dataset.key;
            if (key === ' ') return;
            cap.setAttribute('role', 'button');
            cap.tabIndex = 0;
            cap.addEventListener('click', () => this.showLetter(key));
            cap.addEventListener('keydown', e => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                this.showLetter(key);
            });
        });
    },

    // Each day's accuracy (%) and speed (wpm) for one letter
    daily(key) {
        return (this.history[key] || []).map(([day, hits, misses, ms, timed]) => ({
            label: new Date(`${day}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            accuracy: hits + misses > 0 ? Math.round(hits / (hits + misses) * 100) : null,
            wpm: ms > 0 ? Math.round(timed * 12000 / ms) : null // Five letters make a word
        }));
    },

    showLetter(key) {
        this.keyboard.querySelectorAll('[role="button"]').forEach(cap => {
            cap.setAttribute('aria-pressed', cap.dataset.key === key);
        });
        const days = this.daily(key);
        document.getElementById('key-progress-text').textContent = this.describe(key, days);
        this.draw(days);
    },

    describe(key, days) {
        const name = `“${key}”`;
        if (days.length === 0) return `No progress recorded for ${name} yet.`;
        const first = days[0];
        const last = days[days.length - 1];
        const speed = d => d.wpm === null ? '' : `, ${d.wpm} wpm`;
        if (days.length === 1) return `${name} on ${first.label}: ${first.accuracy}% accuracy${speed(first)}. Type on another day to see the change.`;
        const change = first.wpm === null || last.wpm === null ? '' : ` and ${first.wpm} → ${last.wpm} wpm`;
        return `${name} since ${first.label}: ${first.accuracy}% → ${last.accuracy}% accuracy${change}`;
    },

    draw(days) {
        const { accent, text, muted, bg } = themeColors();
        const line = (label, field, color, axis, dash = []) => ({
            label, data: days.map(d => d[field]), yAxisID: axis,
            borderColor: color, pointBackgroundColor: color,
            borderWidth: 2, borderDash: dash, pointRadius: 3, tension: 0.3, spanGaps: true
        });
        const axis = (position, title, color, extra) => ({
            position, title: { display: true, text: title, color }, ticks: { color, precision: 0 },
            grid: { display: position === 'left', color: `${muted}22` }, ...extra
        });
        if (this.chart) this.chart.destroy();
        this.chart = new Chart(document.getElementById('keyChart'), {
            type: 'line',
            data: {
                labels: days.map(d => d.label),
                datasets: [line('Speed (wpm)', 'wpm', accent, 'y'), line('Accuracy (%)', 'accuracy', text, 'y1', [4, 4])]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { labels: { color: muted, boxWidth: 24, boxHeight: 0 } },
                    tooltip: { backgroundColor: bg, titleColor: text, bodyColor: text }
                },
                scales: {
                    x: { ticks: { color: muted, maxTicksLimit: 8 }, grid: { display: false } },
                    y: axis('left', 'Speed', accent, { grace: '20%' }),
                    y1: axis('right', 'Accuracy', text, { suggestedMin: 80, max: 100 })
                }
            }
        });
    }
};

document.addEventListener('DOMContentLoaded', () => Practice.init());
