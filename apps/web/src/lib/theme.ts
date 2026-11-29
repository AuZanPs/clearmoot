export type Mode = 'light' | 'dark' | 'system';
const KEY = 'clearmoot:mode';

export function storedMode(): Mode {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function applyMode(mode: Mode) {
  const root = document.documentElement;
  if (mode === 'system') root.removeAttribute('data-mode');
  else root.setAttribute('data-mode', mode);
  try {
    if (mode === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, mode);
  } catch {
    /* private mode: the choice lasts for this page only */
  }
}

export function applyStoredMode() {
  applyMode(storedMode());
}

export function resolvedMode(): 'light' | 'dark' {
  const m = storedMode();
  if (m !== 'system') return m;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
