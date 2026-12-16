import { Moon, Sun } from 'lucide-react';
import { useUiStore } from '../store/uiStore';

/** Sliding dark/light theme switch control shared across profile menu and settings. */
export function ThemeSlideToggle() {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const isDark = theme === 'night';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Toggle dark or light theme"
      onClick={toggleTheme}
      className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors duration-300 ${
        isDark
          ? 'border-indigo-400/50 bg-indigo-600/80'
          : 'border-amber-400/60 bg-amber-400/85'
      }`}
    >
      <span
        className={`flex h-5.5 w-5.5 items-center justify-center rounded-full bg-white shadow-md transition-transform duration-300 ease-out ${
          isDark ? 'translate-x-7 text-indigo-600' : 'translate-x-0 text-amber-500'
        }`}
      >
        {isDark ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
      </span>
    </button>
  );
}
