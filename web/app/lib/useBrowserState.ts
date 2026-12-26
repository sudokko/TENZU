"use client";

import { useState, useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** SSR と hydration 中は初期値を表示し、復元が済むまで呼び出し側の書き戻しを待つ。 */
export function useBrowserState<T>(initial: T, read: () => T) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [value, setValue] = useState<T>(() => {
    if (typeof window === "undefined") return initial;
    try { return read(); } catch { return initial; }
  });
  return [ready ? value : initial, setValue, ready] as const;
}
