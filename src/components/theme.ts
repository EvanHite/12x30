"use client";

import { useCallback, useEffect, useState } from "react";
import { THEME_KEY as KEY } from "@/lib/theme-boot";

export type Theme = "light" | "dark";
function applyTheme(t: Theme) {
  const d = document.documentElement;
  d.dataset.theme = t;
  d.style.colorScheme = t;
  syncThemeColor(t);
}

/** Point every theme-color tag at the chosen theme so the phone's browser bar matches the app. */
function syncThemeColor(t: Theme) {
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute("content", t === "dark" ? "#15171c" : "#f3f4f6");
}

export function useTheme() {
  // Only rendered on the client (after the state loads), so reading the DOM here is safe.
  const [theme, setTheme] = useState<Theme>(() =>
    typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? "dark" : "light",
  );

  useEffect(() => syncThemeColor(theme), [theme]);

  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const follow = () => {
      if (localStorage.getItem(KEY)) return;
      const t: Theme = media.matches ? "dark" : "light";
      applyTheme(t);
      setTheme(t);
    };
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, []);

  const toggle = useCallback(() => {
    const next: Theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    localStorage.setItem(KEY, next);
    applyTheme(next);
    setTheme(next);
  }, []);

  return { theme, toggle };
}
