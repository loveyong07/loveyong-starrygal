import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import type { Appearance } from "@/features/galgame/appearance";
import { resolvePaletteAccent } from "@/lib/liquid-glass/optics";

export type LiquidGlassContextValue = {
  appearance: Appearance;
  theme: "light" | "dark";
  accentColor: string;
};

const LiquidGlassContext = createContext<LiquidGlassContextValue>({
  appearance: {
    opacity: 38,
    blur: 6,
    wallpaperOpacity: 100,
    contentOpacity: 0,
    particles: true,
    reduceMotion: false,
    palette: "blue",
    themeMode: "light",
    wallpaper: "",
  },
  theme: "light",
  accentColor: "#5b87b9",
});

export function LiquidGlassProvider({
  appearance,
  theme,
  children,
}: {
  appearance: Appearance;
  theme: "light" | "dark";
  children: ReactNode;
}) {
  const wallpaperRev = useRef(0);
  const lastWallpaper = useRef<string>(
    `${appearance.wallpaper}|${appearance.wallpaperOpacity}`,
  );

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.reduceMotion = String(appearance.reduceMotion);
    const key = `${appearance.wallpaper}|${appearance.wallpaperOpacity}`;
    if (key !== lastWallpaper.current) {
      lastWallpaper.current = key;
      wallpaperRev.current += 1;
      root.dataset.wallpaperRev = String(wallpaperRev.current);
    }
  }, [
    appearance.reduceMotion,
    appearance.wallpaper,
    appearance.wallpaperOpacity,
  ]);

  const value = useMemo<LiquidGlassContextValue>(
    () => ({
      appearance,
      theme,
      accentColor: resolvePaletteAccent(appearance.palette, theme),
    }),
    [appearance, theme],
  );

  return (
    <LiquidGlassContext.Provider value={value}>
      {children}
    </LiquidGlassContext.Provider>
  );
}

export function useLiquidGlassContext(): LiquidGlassContextValue {
  return useContext(LiquidGlassContext);
}
