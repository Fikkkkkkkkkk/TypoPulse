// Per-letter typing stats: { letter: [hits, misses, totalMs, timedKeystrokes] }
// Signed-in users' stats live on the server; guests' stats live in this browser.

const KeyStats = {
    STORAGE_KEY: 'typopulse-key-stats',
    DECAY: 0.9, // Same weight as KeyStat.DECAY on the server
    MIN_SAMPLES: 5,

    // Today's date where the user is, as YYYY-MM-DD
    today() {
        const d = new Date();
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    },

    async load() {
        if (window.isLoggedIn) {
            const response = await fetch('/api/keys');
            if (!response.ok) throw new Error('Could not load key stats');
            return response.json();
        }
        try {
            return JSON.parse(localStorage.getItem(this.STORAGE_KEY)) || {};
        } catch (err) {
            return {};
        }
    },

    // Returns the user's daily practice progress, or null for guests
    async save(delta, isPractice = false) {
        if (Object.keys(delta).length === 0) return null;
        if (window.isLoggedIn) {
            const response = await fetch('/api/keys', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': window.csrfToken },
                body: JSON.stringify({ keys: delta, day: this.today(), practice: isPractice })
            });
            if (!response.ok) throw new Error('Could not save key stats');
            return response.json();
        }
        const merged = this.merge(await this.load(), delta);
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(merged));
        return null;
    },

    merge(stats, delta) {
        const merged = { ...stats };
        for (const [key, values] of Object.entries(delta)) {
            const old = merged[key] || [0, 0, 0, 0];
            merged[key] = values.map((v, i) => old[i] * this.DECAY + v);
        }
        return merged;
    },

    // Score letters by mistakes and slowness. Higher means weaker.
    analyze(stats) {
        const letters = Object.entries(stats)
            .filter(([, [hits, misses]]) => hits + misses >= this.MIN_SAMPLES)
            .map(([key, [hits, misses, ms, timed]]) => ({
                key,
                errorRate: misses / (hits + misses),
                avgMs: timed > 0 ? ms / timed : null
            }));
        
        const speeds = letters.filter(l => l.avgMs !== null).map(l => l.avgMs);
        const meanMs = speeds.reduce((a, b) => a + b, 0) / (speeds.length || 1);
        
        letters.forEach(l => {
            const slowness = l.avgMs !== null && meanMs > 0 ? Math.max(0, l.avgMs / meanMs - 1) : 0;
            l.score = l.errorRate * 3 + slowness;
        });
        return letters.sort((a, b) => b.score - a.score);
    },

    weakest(stats, count = 5) {
        return this.analyze(stats).filter(l => l.score > 0).slice(0, count).map(l => l.key);
    },

    // Tint a keyboard's keys: the stronger the colour, the weaker the letter
    paint(keyboard, stats) {
        this.clear(keyboard);
        this.analyze(stats).forEach(l => {
            const cap = keyboard.querySelector(`.key-cap[data-key="${l.key}"]`);
            if (!cap) return;
            cap.classList.add('key-heat');
            cap.style.setProperty('--heat', `${Math.round(Math.min(l.score, 1) * 80)}%`);
            const speed = l.avgMs === null ? '' : `, ${Math.round(l.avgMs)} ms`;
            cap.title = `${l.key}: ${Math.round(l.errorRate * 100)}% errors${speed}`;
        });
    },

    clear(keyboard) {
        keyboard.querySelectorAll('.key-heat').forEach(cap => {
            cap.classList.remove('key-heat');
            cap.removeAttribute('title');
        });
    }
};

if (typeof module !== 'undefined') module.exports = KeyStats;
