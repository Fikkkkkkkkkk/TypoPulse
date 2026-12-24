// Themes, fonts and word spacing. Loaded on every page, so saved choices apply everywhere.

// Muted, success and error colours are kept at 4.5:1 or more against the background
const GLOBAL_THEMES = {
    'pulse': { name: 'Pulse (Default)', bg: '#1d1a26', panel: '#272333ef', accent: '#5ee6b8', success: '#5ee6b8', error: '#ff7a90', text: '#ece8f5', muted: '#a098b5', border: '#ffffff0d', scrollThumb: '#ffffff18' },
    'dracula': { name: 'Dracula', bg: '#282a36', panel: '#1d1f27ef', accent: '#bd93f9', success: '#50fa7b', error: '#ff5555', text: '#f8f8f2', muted: '#8692b9', border: '#ffffff0d', scrollThumb: '#ffffff18' },
    'nord': { name: 'Nord', bg: '#2e3440', panel: '#242933ef', accent: '#88c0d0', success: '#a3be8c', error: '#d08b91', text: '#d8dee9', muted: '#939db2', border: '#ffffff0d', scrollThumb: '#ffffff18' },
    'bento': { name: 'Bento', bg: '#2d3142', panel: '#202330ef', accent: '#ef8354', success: '#8e9cb3', error: '#e9768a', text: '#bfc0c0', muted: '#8e9cb3', border: '#ffffff0d', scrollThumb: '#ffffff18' },
    'cyberpunk': { name: 'Cyberpunk', bg: '#18191e', panel: '#111216ef', accent: '#ff0055', success: '#00ffaa', error: '#ff0055', text: '#e2e4e9', muted: '#7a829a', border: '#ffffff0d', scrollThumb: '#ffffff18' },
    'carbon': { name: 'Carbon', bg: '#161616', panel: '#262626ef', accent: '#f66e0d', success: '#39b54a', error: '#ff4a4a', text: '#f5e6c8', muted: '#8e8e8e', border: '#ffffff0d', scrollThumb: '#ffffff18' },
    'gruvbox-dark': { name: 'Gruvbox Dark', bg: '#282828', panel: '#1d2021ef', accent: '#d79921', success: '#b8bb26', error: '#fb5643', text: '#ebdbb2', muted: '#9b8d7f', border: '#ffffff0d', scrollThumb: '#ffffff18' },
    'matrix': { name: 'Matrix', bg: '#000000', panel: '#080808ef', accent: '#15ff00', success: '#00ff00', error: '#ff0000', text: '#15ff00', muted: '#008f00', border: '#15ff0015', scrollThumb: '#15ff0025' },
    'rose-pine': { name: 'Rose Pine', bg: '#191724', panel: '#1f1d2eef', accent: '#ebbcba', success: '#3d90b1', error: '#eb6f92', text: '#e0def4', muted: '#908caa', border: '#ffffff0d', scrollThumb: '#ffffff18' },
    'one-dark': { name: 'One Dark', bg: '#282c34', panel: '#21252bef', accent: '#61afef', success: '#98c379', error: '#e1727b', text: '#abb2bf', muted: '#8e95a2', border: '#ffffff0d', scrollThumb: '#ffffff18' }
};

// Apply Theme function
function applyGlobalTheme(themeId) {
    const theme = GLOBAL_THEMES[themeId];
    const root = document.documentElement;

    root.style.setProperty('--color-bg', theme.bg);
    root.style.setProperty('--color-panel', theme.panel);
    root.style.setProperty('--color-accent', theme.accent);
    root.style.setProperty('--color-success', theme.success);
    root.style.setProperty('--color-error', theme.error);
    root.style.setProperty('--color-text', theme.text);
    root.style.setProperty('--color-muted', theme.muted);
    root.style.setProperty('--color-border', theme.border);
    root.style.setProperty('--color-scroll-thumb', theme.scrollThumb);

    document.getElementById('footer-theme-name').textContent = theme.name.replace(' (Default)', '').toLowerCase();
    localStorage.setItem('typopulse-theme', themeId);
}

// Initialize User Prefs
const savedTheme = localStorage.getItem('typopulse-theme');
applyGlobalTheme(savedTheme in GLOBAL_THEMES ? savedTheme : 'pulse');

const FONT_FAMILIES = {
    'jetbrains-mono': { name: 'JetBrains Mono', family: "'JetBrains Mono', monospace" },
    'fira-code': { name: 'Fira Code', family: "'Fira Code', monospace" },
    'roboto-mono': { name: 'Roboto Mono', family: "'Roboto Mono', monospace" },
    'source-code-pro': { name: 'Source Code Pro', family: "'Source Code Pro', monospace" },
    'inconsolata': { name: 'Inconsolata', family: "'Inconsolata', monospace" },
    'space-mono': { name: 'Space Mono', family: "'Space Mono', monospace" },
    'courier-prime': { name: 'Courier Prime', family: "'Courier Prime', monospace" },
    'ibm-plex-mono': { name: 'IBM Plex Mono', family: "'IBM Plex Mono', monospace" },
    'ubuntu-mono': { name: 'Ubuntu Mono', family: "'Ubuntu Mono', monospace" },
    'anonymous-pro': { name: 'Anonymous Pro', family: "'Anonymous Pro', monospace" },
    'outfit': { name: 'Outfit', family: "'Outfit', sans-serif" },
    'inter': { name: 'Inter', family: "'Inter', sans-serif" },
    'roboto': { name: 'Roboto', family: "'Roboto', sans-serif" },
    'lexend-deca': { name: 'Lexend Deca', family: "'Lexend Deca', sans-serif" },
    'montserrat': { name: 'Montserrat', family: "'Montserrat', sans-serif" },
    'poppins': { name: 'Poppins', family: "'Poppins', sans-serif" },
    'plus-jakarta': { name: 'Plus Jakarta Sans', family: "'Plus Jakarta Sans', sans-serif" },
    'playfair': { name: 'Playfair Display', family: "'Playfair Display', serif" },
    'merriweather': { name: 'Merriweather', family: "'Merriweather', serif" },
    'special-elite': { name: 'Special Elite', family: "'Special Elite', cursive, serif" },
    'lora': { name: 'Lora', family: "'Lora', serif" }
};

function applyGlobalFont(fontId) {
    const fontObj = FONT_FAMILIES[fontId] || FONT_FAMILIES['jetbrains-mono'];
    document.documentElement.style.setProperty('--font-typing', fontObj.family);
    localStorage.setItem('typopulse-font', fontId);
}

const initFont = localStorage.getItem('typopulse-font') || 'jetbrains-mono';
applyGlobalFont(initFont);

const SPACING_MAP = {
    'compact': '0.5em',
    'normal': '0.8em',
    'wide': '1.2em',
    'extra-wide': '1.6em'
};

function applyGlobalSpacing(spacingId) {
    const spacingVal = SPACING_MAP[spacingId] || SPACING_MAP['normal'];
    document.documentElement.style.setProperty('--word-spacing', spacingVal);
    localStorage.setItem('typopulse-spacing', spacingId);
}

const initSpacing = localStorage.getItem('typopulse-spacing') || 'normal';
applyGlobalSpacing(initSpacing);
