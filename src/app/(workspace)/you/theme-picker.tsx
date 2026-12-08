"use client";

import { THEME_LABELS, useTheme } from "@/lib/theme/use-theme";

/** Light, dark, or the device's own: the same choice as the account menu's on a desktop. */
export function ThemePicker() {
  const [theme, setTheme] = useTheme();
  return (
    <div className="flex flex-col gap-2">
      <span id="appearance-label" className="text-[13px] font-semibold">
        Appearance
      </span>
      <div role="radiogroup" aria-labelledby="appearance-label" className="grid grid-cols-3 gap-2">
        {THEME_LABELS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={theme === value}
            onClick={() => setTheme(value)}
            className="h-11 rounded-[10px] border border-line bg-surface text-[14px] font-semibold text-ink hover:bg-soft aria-checked:border-transparent aria-checked:bg-accent-soft aria-checked:text-accent-ink"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
