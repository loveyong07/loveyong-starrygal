export type BackgroundMode = "white" | "stock" | "custom";
export const WALLPAPER_REF = "preview-media://wallpaper";

export type ThemeMode = "light" | "dark" | "system";

/** Appearance is normalized separately from storage so old preferences remain usable. */
export interface Appearance {
  opacity: number;
  blur: number;
  wallpaperOpacity: number;
  contentOpacity: number;
  particles: boolean;
  reduceMotion: boolean;
  palette: "blue" | "lilac" | "rose";
  themeMode: ThemeMode;
  backgroundMode: BackgroundMode;
  /** Durable reference only; object URLs are never saved or used as preferences. */
  wallpaper: string;
}

export const defaultAppearance: Appearance = {
  opacity: 38,
  blur: 6,
  wallpaperOpacity: 100,
  contentOpacity: 0,
  particles: true,
  reduceMotion: false,
  palette: "blue",
  themeMode: "light",
  backgroundMode: "white",
  wallpaper: "",
};

export function resolveThemeMode(
  themeMode: ThemeMode,
  prefersDark: boolean,
): "light" | "dark" {
  if (themeMode === "dark") return "dark";
  if (themeMode === "system") return prefersDark ? "dark" : "light";
  return "light";
}

function bounded(value: unknown, fallback: number, max = 100): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(max, value))
    : fallback;
}

export function normalizeAppearance(value: unknown): Appearance {
  // A missing key is a fresh profile. In 0.x a saved record with no image
  // meant the original sky/lake wallpaper, even when its opacity was zero.
  if (!value || typeof value !== "object" || Array.isArray(value))
    return { ...defaultAppearance };
  const saved = value as Partial<Appearance>;
  const wallpaper =
    typeof saved.wallpaper === "string" &&
    (saved.wallpaper === WALLPAPER_REF ||
      /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+={0,2}$/i.test(
        saved.wallpaper,
      ))
      ? saved.wallpaper
      : "";
  const backgroundMode =
    saved.backgroundMode === "white" ||
    saved.backgroundMode === "stock" ||
    saved.backgroundMode === "custom"
      ? saved.backgroundMode
      : wallpaper
        ? "custom"
        : "stock";
  return {
    opacity: bounded(saved.opacity, defaultAppearance.opacity),
    blur: bounded(saved.blur, defaultAppearance.blur, 24),
    wallpaperOpacity: bounded(saved.wallpaperOpacity, 100),
    contentOpacity: bounded(saved.contentOpacity, 0),
    particles: typeof saved.particles === "boolean" ? saved.particles : true,
    reduceMotion: saved.reduceMotion === true,
    palette:
      saved.palette === "lilac" || saved.palette === "rose"
        ? saved.palette
        : "blue",
    themeMode:
      saved.themeMode === "dark" || saved.themeMode === "system"
        ? saved.themeMode
        : "light",
    backgroundMode,
    wallpaper,
  };
}

/** Keep inactive images available when resetting materials or switching backgrounds. */
export function resetAppearance(appearance: Appearance): Appearance {
  return { ...defaultAppearance, wallpaper: appearance.wallpaper };
}

/** Missing or corrupt media has a visual fallback, not a destructive migration. */
export function visibleBackground(
  mode: BackgroundMode,
  customUrl: string,
): BackgroundMode {
  return mode === "custom" && !customUrl ? "white" : mode;
}

// Presets change materials only. They never replace the user's image or theme.
export const GLASS_PRESETS = [
  {
    name: "通透",
    description: "让壁纸透进来",
    values: { opacity: 18, blur: 3, contentOpacity: 0, wallpaperOpacity: 100 },
  },
  {
    name: "柔和",
    description: "光影与阅读之间",
    values: { opacity: 38, blur: 8, contentOpacity: 8, wallpaperOpacity: 100 },
  },
  {
    name: "阅读",
    description: "给文字多一点衬托",
    values: { opacity: 60, blur: 14, contentOpacity: 32, wallpaperOpacity: 85 },
  },
] as const;
