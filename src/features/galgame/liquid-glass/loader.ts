import { useEffect, useSyncExternalStore } from "react";

export type LiquidGlassCore = typeof import("@/lib/liquid-glass/core/bundle");

let supportsWebGL2: boolean | undefined;
let coreModule: LiquidGlassCore | null = null;
let loadPromise: Promise<LiquidGlassCore | null> | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function isLiquidGlassSupported(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) {
    return false;
  }
  if (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(forced-colors: active)").matches
  ) {
    return false;
  }
  // Multiple surfaces mount together (twice in StrictMode). Probing a fresh
  // GL context for each of them can exhaust the WebView context budget.
  if (supportsWebGL2 !== undefined) return supportsWebGL2;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true }) ||
      canvas.getContext("webgl2");
    supportsWebGL2 = Boolean(gl);
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return supportsWebGL2;
  } catch {
    return false;
  }
}

export function preloadLiquidGlass(): Promise<LiquidGlassCore | null> | null {
  if (coreModule) return Promise.resolve(coreModule);
  if (loadPromise) return loadPromise;
  if (!isLiquidGlassSupported()) {
    if (typeof document !== "undefined") {
      document.documentElement.dataset.liquidGlass = "fallback";
    }
    return null;
  }
  loadPromise = import("@/lib/liquid-glass/core/bundle")
    .then((mod) => {
      coreModule = mod;
      mod.setGlassTempo("quick");
      if (typeof document !== "undefined") {
        document.documentElement.dataset.liquidGlass = "ready";
      }
      notify();
      return mod;
    })
    .catch(() => {
      if (typeof document !== "undefined") {
        document.documentElement.dataset.liquidGlass = "fallback";
      }
      loadPromise = null;
      return null;
    });
  return loadPromise;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): LiquidGlassCore | null {
  return coreModule;
}

export function useLiquidGlassCore(): LiquidGlassCore | null {
  const core = useSyncExternalStore(subscribe, getSnapshot, () => null);
  useEffect(() => {
    if (core || loadPromise) return undefined;
    if (!isLiquidGlassSupported()) {
      if (typeof document !== "undefined") {
        document.documentElement.dataset.liquidGlass = "fallback";
      }
      return undefined;
    }
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      if (!cancelled) void preloadLiquidGlass();
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [core]);
  return core;
}
