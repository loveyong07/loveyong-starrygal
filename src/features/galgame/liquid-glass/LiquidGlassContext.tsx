import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import {
  defaultAppearance,
  type Appearance,
} from "@/features/galgame/appearance";
import { resolvePaletteAccent } from "@/lib/liquid-glass/optics";

export type LiquidGlassContextValue = {
  appearance: Appearance;
  theme: "light" | "dark";
  accentColor: string;
};

const LiquidGlassContext = createContext<LiquidGlassContextValue>({
  appearance: defaultAppearance,
  theme: "light",
  accentColor: resolvePaletteAccent(defaultAppearance.palette, "light"),
});

export function LiquidGlassProvider({
  appearance,
  wallpaperUrl,
  theme,
  children,
}: {
  appearance: Appearance;
  wallpaperUrl: string;
  theme: "light" | "dark";
  children: ReactNode;
}) {
  const wallpaperRev = useRef(0);
  const lastWallpaper = useRef({
    url: wallpaperUrl,
    opacity: appearance.wallpaperOpacity,
  });

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.reduceMotion = String(appearance.reduceMotion);
    const { url, opacity } = lastWallpaper.current;
    if (url !== wallpaperUrl || opacity !== appearance.wallpaperOpacity) {
      lastWallpaper.current = {
        url: wallpaperUrl,
        opacity: appearance.wallpaperOpacity,
      };
      wallpaperRev.current += 1;
      root.dataset.wallpaperRev = String(wallpaperRev.current);
    }
  }, [appearance.reduceMotion, wallpaperUrl, appearance.wallpaperOpacity]);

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
