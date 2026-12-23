const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_GLOBAL_EFFECTS = {
  accentGlow: true,
};

function normalizeGlobalEffects(raw) {
  return {
    accentGlow:
      raw && typeof raw.accentGlow === 'boolean'
        ? raw.accentGlow
        : DEFAULT_GLOBAL_EFFECTS.accentGlow,
  };
}

const BUILTIN_THEMES = [
  {
    id: 'wired-neon',
    name: 'Wired Neon',
    description: 'Signature pink-to-orange theme matching the Wired branding',
    builtin: true,
    mode: 'dark',
    colors: {
      bg: '#0b0812',
      surface: '#151022',
      surfaceHover: '#221a36',
      playerBar: '#100c1c',
      accent: '#ff477e',
      accentSecondary: '#ff9248',
      text: '#f8f4ff',
      textMuted: '#a698c2',
    },
    effects: {
      glassmorphism: true,
      accentGlow: true,
      wallpaperUrl: '',
      wallpaperOpacity: 0.24,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
  {
    id: 'wired-lain',
    name: 'The Wired (Lain)',
    description: 'Cyber terminal black with crimson-neon and phosphor cyan highlights',
    builtin: true,
    mode: 'dark',
    colors: {
      bg: '#05070a',
      surface: '#0c1017',
      surfaceHover: '#161e2b',
      playerBar: '#080b10',
      accent: '#ff2a6d',
      accentSecondary: '#05d9e8',
      text: '#e6f1ff',
      textMuted: '#7f93ad',
    },
    effects: {
      glassmorphism: true,
      accentGlow: true,
      wallpaperUrl: '',
      wallpaperOpacity: 0.2,
      wallpaperBlur: 6,
    },
    customCss: `/* Subtle Wired CRT scanline sheen */
body::after {
  content: "";
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 9999;
  background: repeating-linear-gradient(
    0deg,
    rgba(5, 217, 232, 0.018) 0px,
    rgba(5, 217, 232, 0.018) 1px,
    transparent 1px,
    transparent 3px
  );
}`,
  },
  {
    id: 'default',
    name: 'Default Dark',
    description: 'Original dark palette with Wired branding',
    builtin: true,
    isNativeDefault: true,
    mode: 'dark',
    colors: {
      bg: '#030303',
      surface: '#121212',
      surfaceHover: '#212121',
      playerBar: '#212121',
      accent: '#ff0033',
      accentSecondary: '#ff4e45',
      text: '#ffffff',
      textMuted: '#aaaaaa',
    },
    effects: {
      glassmorphism: false,
      accentGlow: false,
      wallpaperUrl: '',
      wallpaperOpacity: 0.2,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
  {
    id: 'oled-black',
    name: 'OLED Pitch Black',
    description: 'True #000000 black background built for OLED panels',
    builtin: true,
    mode: 'dark',
    colors: {
      bg: '#000000',
      surface: '#0a0a0a',
      surfaceHover: '#171717',
      playerBar: '#050505',
      accent: '#ff3b5c',
      accentSecondary: '#ff7b54',
      text: '#ffffff',
      textMuted: '#8f8f8f',
    },
    effects: {
      glassmorphism: false,
      accentGlow: true,
      wallpaperUrl: '',
      wallpaperOpacity: 0.2,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
  {
    id: 'midnight-indigo',
    name: 'Midnight Indigo',
    description: 'Deep twilight indigo with electric violet accents',
    builtin: true,
    mode: 'dark',
    colors: {
      bg: '#0b0f1e',
      surface: '#131a30',
      surfaceHover: '#1e2847',
      playerBar: '#0e1426',
      accent: '#6366f1',
      accentSecondary: '#a855f7',
      text: '#eef2ff',
      textMuted: '#94a3c8',
    },
    effects: {
      glassmorphism: true,
      accentGlow: true,
      wallpaperUrl: '',
      wallpaperOpacity: 0.24,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
  {
    id: 'sakura-rose',
    name: 'Sakura Rosé',
    description: 'Warm plum dark tones paired with soft cherry blossom pink',
    builtin: true,
    mode: 'dark',
    colors: {
      bg: '#140d17',
      surface: '#1f1524',
      surfaceHover: '#2d1f35',
      playerBar: '#19101e',
      accent: '#f472b6',
      accentSecondary: '#fda4af',
      text: '#fdf2f8',
      textMuted: '#b89ab0',
    },
    effects: {
      glassmorphism: true,
      accentGlow: true,
      wallpaperUrl: '',
      wallpaperOpacity: 0.24,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
  {
    id: 'nord-frost',
    name: 'Nordic Frost',
    description: 'Arctic slate blue-grey with crisp frost cyan highlights',
    builtin: true,
    mode: 'dark',
    colors: {
      bg: '#242933',
      surface: '#2e3440',
      surfaceHover: '#3b4252',
      playerBar: '#272c36',
      accent: '#88c0d0',
      accentSecondary: '#81a1c1',
      text: '#eceff4',
      textMuted: '#a5b1c2',
    },
    effects: {
      glassmorphism: true,
      accentGlow: false,
      wallpaperUrl: '',
      wallpaperOpacity: 0.22,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
  {
    id: 'matcha-forest',
    name: 'Matcha Forest',
    description: 'Deep pine shadows with calm emerald and mint highlights',
    builtin: true,
    mode: 'dark',
    colors: {
      bg: '#09120e',
      surface: '#112019',
      surfaceHover: '#1a3026',
      playerBar: '#0d1914',
      accent: '#34d399',
      accentSecondary: '#6ee7b7',
      text: '#ecfdf5',
      textMuted: '#8bb5a3',
    },
    effects: {
      glassmorphism: true,
      accentGlow: true,
      wallpaperUrl: '',
      wallpaperOpacity: 0.22,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
  {
    id: 'coffee-espresso',
    name: 'Espresso Mocha',
    description: 'Rich roasted dark brown with warm amber and gold highlights',
    builtin: true,
    mode: 'dark',
    colors: {
      bg: '#120e0b',
      surface: '#1c1612',
      surfaceHover: '#2b221c',
      playerBar: '#17120e',
      accent: '#d97706',
      accentSecondary: '#f59e0b',
      text: '#f8f1e7',
      textMuted: '#a89684',
    },
    effects: {
      glassmorphism: true,
      accentGlow: true,
      wallpaperUrl: '',
      wallpaperOpacity: 0.22,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
  {
    id: 'wired-daylight',
    name: 'Wired Daylight',
    description: 'Crisp porcelain white with the signature Wired pink-to-orange accent',
    builtin: true,
    mode: 'light',
    colors: {
      bg: '#f7f6fb',
      surface: '#ffffff',
      surfaceHover: '#efeaf8',
      playerBar: '#ffffff',
      accent: '#ec2c69',
      accentSecondary: '#f97316',
      text: '#181326',
      textMuted: '#64597a',
    },
    effects: {
      glassmorphism: true,
      accentGlow: false,
      wallpaperUrl: '',
      wallpaperOpacity: 0.16,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
  {
    id: 'cloud-minimal',
    name: 'Cloud Light',
    description: 'Clean bright minimal daylight mode with vivid ruby highlights',
    builtin: true,
    mode: 'light',
    colors: {
      bg: '#f8f9fb',
      surface: '#ffffff',
      surfaceHover: '#eef0f5',
      playerBar: '#ffffff',
      accent: '#e11d48',
      accentSecondary: '#fb7185',
      text: '#111827',
      textMuted: '#6b7280',
    },
    effects: {
      glassmorphism: false,
      accentGlow: false,
      wallpaperUrl: '',
      wallpaperOpacity: 0.16,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
  {
    id: 'sakura-blossom',
    name: 'Sakura Blossom',
    description: 'Soft blush-white aesthetic with cherry blossom rose accents',
    builtin: true,
    mode: 'light',
    colors: {
      bg: '#fdf6f9',
      surface: '#ffffff',
      surfaceHover: '#f9e6ef',
      playerBar: '#fff9fb',
      accent: '#db2777',
      accentSecondary: '#f472b6',
      text: '#2b1423',
      textMuted: '#7d566d',
    },
    effects: {
      glassmorphism: true,
      accentGlow: false,
      wallpaperUrl: '',
      wallpaperOpacity: 0.16,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
  {
    id: 'warm-latte',
    name: 'Warm Latte',
    description: 'Cozy cream-paper light palette with terracotta & caramel accents',
    builtin: true,
    mode: 'light',
    colors: {
      bg: '#f7f2ea',
      surface: '#fdfaf5',
      surfaceHover: '#efe5d8',
      playerBar: '#fbf6ee',
      accent: '#c2410c',
      accentSecondary: '#ea580c',
      text: '#29211a',
      textMuted: '#786858',
    },
    effects: {
      glassmorphism: false,
      accentGlow: false,
      wallpaperUrl: '',
      wallpaperOpacity: 0.16,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
  {
    id: 'glacier-mint',
    name: 'Glacier Mint',
    description: 'Airy ice-blue and seafoam light theme with crisp teal accents',
    builtin: true,
    mode: 'light',
    colors: {
      bg: '#f2f9f9',
      surface: '#ffffff',
      surfaceHover: '#e0f2f1',
      playerBar: '#f8fcfc',
      accent: '#0d9488',
      accentSecondary: '#0ea5e9',
      text: '#102a2e',
      textMuted: '#54747a',
    },
    effects: {
      glassmorphism: true,
      accentGlow: false,
      wallpaperUrl: '',
      wallpaperOpacity: 0.16,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
  {
    id: 'lavender-mist',
    name: 'Lavender Mist',
    description: 'Soft periwinkle daylight palette with vivid violet-indigo accents',
    builtin: true,
    mode: 'light',
    colors: {
      bg: '#f5f3ff',
      surface: '#ffffff',
      surfaceHover: '#eae4ff',
      playerBar: '#faf8ff',
      accent: '#7c3aed',
      accentSecondary: '#6366f1',
      text: '#1e1633',
      textMuted: '#695d87',
    },
    effects: {
      glassmorphism: true,
      accentGlow: false,
      wallpaperUrl: '',
      wallpaperOpacity: 0.16,
      wallpaperBlur: 8,
    },
    customCss: '',
  },
];

function isLightHex(hex) {
  if (typeof hex !== 'string') return false;
  let clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.58;
}

function hexToRgba(hex, alpha) {
  if (typeof hex !== 'string') return `rgba(255, 71, 126, ${alpha})`;
  let clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `rgba(255, 71, 126, ${alpha})`;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function sanitizeHex(val, fallback) {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed) || /^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function sanitizeWallpaperUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/')
  ) {
    return trimmed.replace(/["'()\\\r\n]/g, '');
  }
  return '';
}

function normalizeTheme(raw, forceCustom = false) {
  const base = BUILTIN_THEMES[0];
  const colors = raw && raw.colors ? raw.colors : {};
  const effects = raw && raw.effects ? raw.effects : {};
  const bgHex = sanitizeHex(colors.bg, base.colors.bg);

  return {
    id:
      typeof raw?.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : `custom-${Date.now()}`,
    name:
      typeof raw?.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, 48)
        : 'Untitled Theme',
    description:
      typeof raw?.description === 'string'
        ? raw.description.trim().slice(0, 120)
        : 'Custom Wired Downloader theme',
    mode: isLightHex(bgHex) ? 'light' : 'dark',
    builtin: forceCustom ? false : Boolean(raw?.builtin),
    isNativeDefault: forceCustom ? false : Boolean(raw?.isNativeDefault),
    colors: {
      bg: bgHex,
      surface: sanitizeHex(colors.surface, base.colors.surface),
      surfaceHover: sanitizeHex(colors.surfaceHover, base.colors.surfaceHover),
      playerBar: sanitizeHex(colors.playerBar, base.colors.playerBar),
      accent: sanitizeHex(colors.accent, base.colors.accent),
      accentSecondary: sanitizeHex(
        colors.accentSecondary,
        base.colors.accentSecondary
      ),
      text: sanitizeHex(colors.text, base.colors.text),
      textMuted: sanitizeHex(colors.textMuted, base.colors.textMuted),
    },
    effects: {
      glassmorphism: Boolean(effects.glassmorphism),
      accentGlow: Boolean(effects.accentGlow),
      wallpaperUrl: sanitizeWallpaperUrl(effects.wallpaperUrl),
      wallpaperOpacity: Math.min(
        0.9,
        Math.max(0.05, Number(effects.wallpaperOpacity ?? 0.24) || 0.24)
      ),
      wallpaperBlur: Math.min(
        30,
        Math.max(0, Number(effects.wallpaperBlur ?? 8) || 0)
      ),
    },
    customCss: typeof raw?.customCss === 'string' ? raw.customCss : '',
  };
}

function generateAppThemeCSS(themeInput, globalEffects) {
  const theme = normalizeTheme(themeInput);
  const c = theme.colors;
  const fx = theme.effects;
  const isLight = isLightHex(c.bg);
  const hasGlobal = globalEffects && typeof globalEffects === 'object';
  const effectiveGlow = hasGlobal
    ? Boolean(globalEffects.accentGlow)
    : Boolean(fx.accentGlow);
  const hasWallpaper = Boolean(fx.wallpaperUrl);

  const isPureOled = c.bg.toLowerCase() === '#000000' && theme.id === 'oled-black';
  const pageBg = isPureOled
    ? `linear-gradient(160deg, ${hexToRgba(c.accent, 0.08)} 0%, #000000 45%, #000000 100%)`
    : isLight
      ? `radial-gradient(ellipse 85% 65% at 18% 0%, ${hexToRgba(c.accent, 0.11)} 0%, transparent 65%),
         radial-gradient(ellipse 75% 60% at 88% 100%, ${hexToRgba(c.accentSecondary, 0.08)} 0%, transparent 65%),
         linear-gradient(165deg, ${c.surface} 0%, ${c.bg} 55%, ${c.bg} 100%)`
      : `radial-gradient(ellipse 85% 65% at 18% 0%, ${hexToRgba(c.accent, 0.20)} 0%, transparent 65%),
         radial-gradient(ellipse 75% 60% at 88% 100%, ${hexToRgba(c.accentSecondary, 0.13)} 0%, transparent 65%),
         linear-gradient(165deg, ${c.surface} 0%, ${c.bg} 55%, ${c.bg} 100%)`;

  const surfaceBg = hasWallpaper
    ? hexToRgba(c.surface, isLight ? 0.88 : 0.84)
    : c.surface;
  const barBg = hasWallpaper
    ? hexToRgba(c.playerBar, isLight ? 0.90 : 0.88)
    : c.playerBar;

  const wallpaperCSS = hasWallpaper
    ? `
body::before {
  content: "";
  position: fixed;
  inset: -24px;
  z-index: 0;
  pointer-events: none;
  background-image: url("${fx.wallpaperUrl}");
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  opacity: ${fx.wallpaperOpacity};
  filter: blur(${fx.wallpaperBlur}px);
  transform: scale(1.04);
}
`
    : '';

  const glowCSS = effectiveGlow
    ? `
#wd-titlebar::before {
  box-shadow: 0 1px 12px ${hexToRgba(c.accent, 0.55)};
}
.wd-btn-primary {
  box-shadow: 0 4px 18px ${hexToRgba(c.accent, 0.35)};
}
.wd-btn-primary:hover:not(:disabled) {
  box-shadow: 0 6px 24px ${hexToRgba(c.accent, 0.48)};
}
.wd-progress-fill {
  box-shadow: 0 0 14px ${hexToRgba(c.accent, 0.55)};
}
.wd-top-tab.active,
.wd-tb-btn.active {
  box-shadow: inset 0 0 0 1px ${hexToRgba(c.accent, 0.28)}, 0 0 16px ${hexToRgba(c.accent, 0.14)};
}
.wd-theme-card.active {
  box-shadow: 0 0 0 1px ${c.accent}, 0 0 18px ${hexToRgba(c.accent, 0.24)};
}
.wd-preset-card.selected {
  box-shadow: 0 0 0 1px ${c.accent}, 0 0 16px ${hexToRgba(c.accent, 0.22)};
}
`
    : `
#wd-titlebar::before,
.wd-btn-primary,
.wd-progress-fill,
.wd-top-tab.active,
.wd-tb-btn.active,
.wd-theme-card.active,
.wd-preset-card.selected {
  box-shadow: none !important;
}
`;

  const shadowCSS = isLight
    ? `
:root {
  --wd-shadow-card: 0 2px 12px ${hexToRgba(c.text, 0.06)};
  --wd-shadow-pop: 0 12px 32px ${hexToRgba(c.text, 0.14)};
  --wd-input-bg: ${hexToRgba(c.text, 0.04)};
}
`
    : `
:root {
  --wd-shadow-card: 0 6px 24px rgba(0, 0, 0, 0.28);
  --wd-shadow-pop: 0 16px 40px rgba(0, 0, 0, 0.52);
  --wd-input-bg: ${hexToRgba(c.bg, 0.65)};
}
`;

  return `
/* === Wired Downloader Theme: ${theme.name.replace(/\*\//g, '')} === */
:root {
  --wd-bg: ${c.bg};
  --wd-surface: ${surfaceBg};
  --wd-surface-solid: ${c.surface};
  --wd-surface-hover: ${c.surfaceHover};
  --wd-bar: ${barBg};
  --wd-accent: ${c.accent};
  --wd-accent-2: ${c.accentSecondary};
  --wd-accent-soft: ${hexToRgba(c.accent, isLight ? 0.11 : 0.16)};
  --wd-accent-soft-2: ${hexToRgba(c.accentSecondary, isLight ? 0.11 : 0.14)};
  --wd-accent-glow: ${effectiveGlow ? hexToRgba(c.accent, 0.45) : 'transparent'};
  --wd-accent-glow-strong: ${effectiveGlow ? hexToRgba(c.accentSecondary, 0.72) : 'transparent'};
  --wd-text: ${c.text};
  --wd-text-muted: ${c.textMuted};
  --wd-border: ${hexToRgba(c.text, isLight ? 0.12 : 0.09)};
  --wd-border-strong: ${hexToRgba(c.text, isLight ? 0.2 : 0.16)};
  --wd-border-accent: ${hexToRgba(c.accent, isLight ? 0.34 : 0.36)};
  --wd-page-bg: ${pageBg};
  --wd-scrollbar: ${hexToRgba(c.accent, isLight ? 0.42 : 0.48)};
  --wd-scrollbar-hover: ${hexToRgba(c.accent, isLight ? 0.65 : 0.78)};
  --wd-ok: ${isLight ? '#059669' : '#34d399'};
  --wd-ok-soft: ${hexToRgba(isLight ? '#059669' : '#34d399', 0.14)};
  --wd-warn: ${isLight ? '#d97706' : '#fbbf24'};
  --wd-warn-soft: ${hexToRgba(isLight ? '#d97706' : '#fbbf24', 0.15)};
  --wd-danger: ${isLight ? '#dc2626' : '#f87171'};
  --wd-danger-soft: ${hexToRgba(isLight ? '#dc2626' : '#f87171', 0.14)};
  color-scheme: ${isLight ? 'light' : 'dark'};
}
${shadowCSS}
${wallpaperCSS}
${glowCSS}
${theme.customCss || ''}
`;
}

function getStorePath(userDataPath) {
  return path.join(userDataPath, 'wired-downloader-themes.json');
}

function loadThemeStore(userDataPath) {
  const storePath = getStorePath(userDataPath);
  const fallback = {
    activeThemeId: 'wired-neon',
    customThemes: [],
    globalEffects: { ...DEFAULT_GLOBAL_EFFECTS },
  };

  try {
    if (!fs.existsSync(storePath)) {
      return fallback;
    }
    const raw = JSON.parse(fs.readFileSync(storePath, 'utf8'));
    const customThemes = Array.isArray(raw.customThemes)
      ? raw.customThemes.map((t) => normalizeTheme(t, true))
      : [];
    const activeThemeId =
      typeof raw.activeThemeId === 'string' && raw.activeThemeId.trim()
        ? raw.activeThemeId.trim()
        : fallback.activeThemeId;
    const globalEffects = normalizeGlobalEffects(raw.globalEffects);
    return { activeThemeId, customThemes, globalEffects };
  } catch (err) {
    console.error('Failed to load theme store:', err);
    return fallback;
  }
}

function saveThemeStore(userDataPath, store) {
  const storePath = getStorePath(userDataPath);
  const safeStore = {
    activeThemeId: store.activeThemeId || 'wired-neon',
    customThemes: Array.isArray(store.customThemes)
      ? store.customThemes.map((t) => normalizeTheme(t, true))
      : [],
    globalEffects: normalizeGlobalEffects(store.globalEffects),
  };
  fs.mkdirSync(path.dirname(storePath), { recursive: true });
  fs.writeFileSync(storePath, JSON.stringify(safeStore, null, 2), 'utf8');
  return safeStore;
}

function getAllThemes(store) {
  return [...BUILTIN_THEMES, ...((store && store.customThemes) || [])];
}

function getActiveTheme(store) {
  const all = getAllThemes(store);
  return all.find((t) => t.id === store?.activeThemeId) || BUILTIN_THEMES[0];
}

module.exports = {
  BUILTIN_THEMES,
  DEFAULT_GLOBAL_EFFECTS,
  isLightHex,
  hexToRgba,
  normalizeTheme,
  normalizeGlobalEffects,
  generateAppThemeCSS,
  loadThemeStore,
  saveThemeStore,
  getAllThemes,
  getActiveTheme,
};
