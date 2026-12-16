import {
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  swipeStep,
  wheelStep,
  type WheelStroke,
  type Step,
} from "./studio-interactions";

interface Gesture {
  id: number;
  x: number;
  y: number;
  at: number;
  width: number;
  locked: boolean;
}

/** Only capture the horizontal axis after intent is clear. No document-level
 * listeners, animation loop or timers: the WebView owns momentum and pinch. */
export function useStorySwipe<T extends HTMLElement>(
  enabled: boolean,
  still: boolean,
  change: (step: Exclude<Step, 0>) => void,
  onTap?: () => void,
) {
  const ref = useRef<T>(null);
  const pointer = useRef<Gesture | null>(null);
  const move = useRef(change);
  move.current = change;

  useEffect(() => {
    const node = ref.current;
    if (!node || !enabled) return;
    let stroke: WheelStroke | null = null;
    const wheel = (event: WheelEvent) => {
      const next = wheelStep(stroke, event);
      stroke = next.stroke;
      if (!stroke || event.defaultPrevented || pointer.current) return;
      // Do not let an intentional horizontal swipe also navigate WebView history.
      if (event.cancelable) event.preventDefault();
      if (next.step) move.current(next.step);
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => {
      pointer.current = null;
      node.removeAttribute("data-dragging");
      node.style.removeProperty("--gg-pull");
      node.removeEventListener("wheel", wheel);
    };
  }, [enabled]);

  function finish(event: ReactPointerEvent<T>, cancelled: boolean) {
    const gesture = pointer.current;
    if (!gesture || event.pointerId !== gesture.id) return;
    pointer.current = null;
    const node = event.currentTarget;
    if (node.hasPointerCapture(gesture.id))
      node.releasePointerCapture(gesture.id);
    node.removeAttribute("data-dragging");
    node.style.removeProperty("--gg-pull");
    if (!enabled || cancelled) return;
    if (!gesture.locked) {
      if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 7)
        onTap?.();
      return;
    }
    const step = swipeStep(
      event.clientX - gesture.x,
      event.clientY - gesture.y,
      event.timeStamp - gesture.at,
      gesture.width,
    );
    if (step) move.current(step);
  }

  return {
    ref,
    "data-swipe": enabled ? "" : undefined,
    onPointerDown(event: ReactPointerEvent<T>) {
      if (!enabled || !event.isPrimary || event.button !== 0 || pointer.current)
        return;
      if (
        (event.target as Element).closest(
          "button, a, input, select, textarea, [data-no-swipe]",
        )
      )
        return;
      pointer.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        at: event.timeStamp,
        width: event.currentTarget.clientWidth,
        locked: false,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: ReactPointerEvent<T>) {
      const gesture = pointer.current;
      if (!gesture || gesture.id !== event.pointerId) return;
      const x = event.clientX - gesture.x;
      const y = event.clientY - gesture.y;
      if (!gesture.locked) {
        if (Math.max(Math.abs(x), Math.abs(y)) < 7) return;
        if (Math.abs(x) < 1.25 * Math.abs(y)) return finish(event, true);
        gesture.locked = true;
        event.currentTarget.dataset.dragging = "";
      }
      if (still) return;
      const pull = 42 * Math.tanh(x / 104);
      event.currentTarget.style.setProperty(
        "--gg-pull",
        pull.toFixed(1) + "px",
      );
    },
    onPointerUp: (event: ReactPointerEvent<T>) => finish(event, false),
    onPointerCancel: (event: ReactPointerEvent<T>) => finish(event, true),
    onLostPointerCapture: (event: ReactPointerEvent<T>) => finish(event, true),
  };
}
