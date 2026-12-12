"use client";

import { useEffect, useState } from "react";
import { SunMoon } from "lucide-react";
import type { ThemeMode } from "@/lib/theme/theme";

const THEME_CHANGE_EVENT = "fake-news:theme-change";

export function ThemeControl({
  initialMode,
  compact = false,
}: {
  initialMode: ThemeMode;
  compact?: boolean;
}) {
  const [mode, setMode] = useState(initialMode);

  useEffect(() => {
    function syncTheme(event: Event) {
      setMode((event as CustomEvent<ThemeMode>).detail);
    }

    window.addEventListener(THEME_CHANGE_EVENT, syncTheme);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, syncTheme);
  }, []);

  function changeTheme(nextMode: ThemeMode) {
    setMode(nextMode);
    document.cookie = `fake_news_theme=${nextMode}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.dataset.theme = nextMode;
    window.dispatchEvent(
      new CustomEvent<ThemeMode>(THEME_CHANGE_EVENT, { detail: nextMode }),
    );
  }

  return (
    <label className={compact ? "theme-control theme-control--compact" : "theme-control"}>
      <span className="sr-only">主题模式</span>
      {compact ? (
        <SunMoon className="theme-control__icon" aria-hidden="true" size={20} />
      ) : null}
      <select
        aria-label="主题模式"
        title={compact ? "主题模式" : undefined}
        value={mode}
        onChange={(event) => changeTheme(event.target.value as ThemeMode)}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
