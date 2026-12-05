"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import {
  readPersistedState,
  writePersistedState,
  type PersistedKey,
} from "../data/persistence";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Hydration-safe state for non-sensitive UI preferences.
 * Initial render uses a stable fallback; localStorage is restored in a layout effect
 * on the client to avoid a visible theme flash without changing server markup.
 */
export function usePersistedState<T>(
  key: PersistedKey,
  fallback: T,
  validate?: (value: unknown) => value is T,
): [T, (next: T | ((current: T) => T)) => void, boolean] {
  const [value, setValue] = useState<T>(fallback);
  const [hydrated, setHydrated] = useState(false);

  useIsomorphicLayoutEffect(() => {
    // Reading localStorage must happen after mount to keep server and client markup identical.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    const restored = readPersistedState(key, fallback, validate);
    setValue(restored);
    if (key === "theme" && typeof document !== "undefined") {
      document.documentElement.dataset.theme = String(restored);
    }
    setHydrated(true);
    // The key and fallback define this hook instance; validators are stable module functions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (key === "theme" && typeof document !== "undefined") {
      document.documentElement.dataset.theme = String(value);
    }
    writePersistedState(key, value);
  }, [hydrated, key, value]);

  return [value, setValue, hydrated];
}
