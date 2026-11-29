import { useState } from 'react';
import { applyMode, resolvedMode } from '../lib/theme';
import { MoonIcon, SunIcon } from './icons';

export function ThemeToggle() {
  const [mode, setMode] = useState(resolvedMode);
  const next = mode === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={next === 'dark' ? 'Dark mode' : 'Light mode'}
      onClick={() => {
        applyMode(next);
        setMode(next);
      }}
    >
      {mode === 'dark' ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
