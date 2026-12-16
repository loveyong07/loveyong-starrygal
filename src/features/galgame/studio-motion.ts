import { useSyncExternalStore, type KeyboardEvent } from "react";
import { targetIndex } from "./studio-interactions";

const media =
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

function subscribe(changed: () => void) {
  media?.addEventListener("change", changed);
  return () => media?.removeEventListener("change", changed);
}

/** This overrides motion at render time, never the user's saved switch. */
export function useReducedMotion() {
  return useSyncExternalStore(
    subscribe,
    () => media?.matches ?? false,
    () => false,
  );
}

/** Native Tab/Enter continue to work when WebGL2 isn't available. */
export function moveGlassSelection(event: KeyboardEvent<HTMLElement>) {
  if (
    event.altKey ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.defaultPrevented
  )
    return;
  const options = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>(
      "[data-glass-option]:not(:disabled)",
    ),
  );
  const index = options.indexOf(event.target as HTMLElement);
  if (index < 0 || options.length < 2) return;
  // The sidebar is a vertical grid on desktop and a horizontal dock on
  // small screens. Use the actual layout, not the flex-direction default.
  const a = options[0].getBoundingClientRect();
  const b = options[1].getBoundingClientRect();
  const vertical = Math.abs(b.top - a.top) > Math.abs(b.left - a.left);
  const next = targetIndex(event.key, index, options.length, vertical);
  if (next === null) return;
  event.preventDefault();
  options[next].focus({ preventScroll: true });
  options[next].click();
}
