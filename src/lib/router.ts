import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const notify = () => { for (const fn of listeners) fn(); };
window.addEventListener("popstate", notify);

export function go(path: string, replace = false) {
  history[replace ? "replaceState" : "pushState"](null, "", path);
  window.scrollTo(0, 0);
  notify();
}
export const usePath = () => useSyncExternalStore(
  (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
  () => location.pathname,
);
