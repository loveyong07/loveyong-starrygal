import type { Appearance } from "@/features/galgame/appearance";
import type { GlassOptics } from "@/lib/liquid-glass/core/glass-layer";

export type PaletteAccent = {
  light: string;
  dark: string;
};

const PALETTE_ACCENTS: Record<Appearance["palette"], PaletteAccent> = {
  blue: { light: "#5b87b9", dark: "#78a9ea" },
  lilac: { light: "#8d7cae", dark: "#b49be8" },
  rose: { light: "#ba819c", dark: "#e19ab8" },
};

export function resolvePaletteAccent(
  palette: Appearance["palette"],
  theme: "light" | "dark",
): string {
  return PALETTE_ACCENTS[palette][theme];
}

export type LiquidGlassVariant =
  | "sidebar"
  | "topbar"
  | "card"
  | "spotlight"
  | "dialog"
  | "input"
  | "button"
  | "bar"
  | "toast";

export type ResolvedGlassParams = {
  tint: number;
  blur: number;
  optics: GlassOptics;
  swell: boolean;
  pull: boolean;
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function resolveGlassParams(
  variant: LiquidGlassVariant,
  appearance: Pick<Appearance, "opacity" | "blur" | "palette" | "reduceMotion">,
  theme: "light" | "dark",
): ResolvedGlassParams {
  const op = clamp(appearance.opacity, 0, 100) / 100;
  const userBlur = clamp(appearance.blur, 0, 24);
  const still = appearance.reduceMotion;

  let tint = 0;
  let blur = 0;
  let optics: GlassOptics;
  let swell = false;
  let pull = false;

  switch (variant) {
    case "sidebar": {
      tint = clamp(op * 0.72 + (theme === "dark" ? 0.14 : 0.08), 0, 0.92);
      blur = clamp(userBlur * 0.65, 0, 18);
      optics = {
        bendMode: "radial",
        borderColor: "#ffffff",
        borderAlpha: 0.62,
        borderWidth: 1,
        outlineColor: "#000000",
        outlineAlpha: 0,
        outlineWidth: 0.1,
        frostMix: 0.94,
        frostEdge: 1.08,
        saturation: 1.45,
        refraction: 0.9,
        bendDepth: 0.65,
        bendCurve: 14,
        dispersion: 0.06,
        magnify: 0,
        rim: 0.85,
        fresnel: 0.7,
        reflection: 0.55,
        caustic: 0.35,
        cursorLight: false,
        shadow: 0.65,
        dark: {
          tint: clamp(op * 0.7 + 0.18, 0, 0.94),
          tintColor: "#11182c",
          borderColor: "#ffffff",
          borderAlpha: 0.18,
        },
      };
      break;
    }
    case "topbar": {
      tint = clamp(op * 0.62 + (theme === "dark" ? 0.12 : 0.06), 0, 0.9);
      blur = clamp(userBlur * 0.6, 0, 16);
      optics = {
        bendMode: "radial",
        borderColor: "#ffffff",
        borderAlpha: 0.65,
        borderWidth: 1,
        outlineColor: "#000000",
        outlineAlpha: 0,
        outlineWidth: 0.1,
        frostMix: 0.94,
        frostEdge: 1.06,
        saturation: 1.48,
        refraction: 0.85,
        bendDepth: 0.6,
        bendCurve: 14,
        dispersion: 0.06,
        magnify: 0,
        rim: 0.9,
        fresnel: 0.72,
        reflection: 0.58,
        caustic: 0.35,
        cursorLight: false,
        shadow: 0.55,
        dark: {
          tint: clamp(op * 0.66 + 0.16, 0, 0.92),
          tintColor: "#11182c",
          borderColor: "#ffffff",
          borderAlpha: 0.18,
        },
      };
      break;
    }
    case "card": {
      tint = clamp(op * 0.78 + (theme === "dark" ? 0.12 : 0.06), 0, 0.92);
      blur = clamp(userBlur * 0.62, 0, 18);
      optics = {
        bendMode: "radial",
        borderColor: "#ffffff",
        borderAlpha: 0.64,
        borderWidth: 1,
        outlineColor: "#000000",
        outlineAlpha: 0,
        outlineWidth: 0.1,
        frostMix: 0.92,
        frostEdge: 1.12,
        saturation: 1.48,
        refraction: 1.0,
        bendDepth: 0.72,
        bendCurve: 12,
        dispersion: 0.08,
        magnify: 0,
        rim: 0.9,
        fresnel: 0.75,
        reflection: 0.6,
        caustic: 0.45,
        cursorLight: false,
        shadow: 0.7,
        dark: {
          tint: clamp(op * 0.76 + 0.16, 0, 0.94),
          tintColor: "#121a30",
          borderColor: "#ffffff",
          borderAlpha: 0.18,
        },
      };
      break;
    }
    case "spotlight": {
      tint = clamp(op * 0.76 + (theme === "dark" ? 0.12 : 0.06), 0, 0.92);
      blur = clamp(userBlur * 0.62, 0, 18);
      optics = {
        bendMode: "radial",
        borderColor: "#ffffff",
        borderAlpha: 0.66,
        borderWidth: 1,
        outlineColor: "#000000",
        outlineAlpha: 0,
        outlineWidth: 0.1,
        frostMix: 0.92,
        frostEdge: 1.12,
        saturation: 1.5,
        refraction: 1.0,
        bendDepth: 0.72,
        bendCurve: 12,
        dispersion: 0.1,
        magnify: 0,
        rim: 1.0,
        fresnel: 0.8,
        reflection: 0.72,
        caustic: 0.5,
        cursorLight: !still,
        shadow: 0.85,
        dark: {
          tint: clamp(op * 0.74 + 0.16, 0, 0.94),
          tintColor: "#131c33",
          borderColor: "#ffffff",
          borderAlpha: 0.2,
        },
      };
      break;
    }
    case "dialog": {
      tint = clamp(0.32 + op * 0.56, 0.2, 0.94);
      blur = clamp(Math.max(4, userBlur * 0.8 + 4), 0, 22);
      optics = {
        bendMode: "radial",
        borderColor: "#ffffff",
        borderAlpha: 0.74,
        borderWidth: 1,
        outlineColor: "#000000",
        outlineAlpha: 0,
        outlineWidth: 0.1,
        frostMix: 0.9,
        frostEdge: 1.18,
        saturation: 1.42,
        refraction: 1.05,
        bendDepth: 0.78,
        bendCurve: 11,
        dispersion: 0.1,
        magnify: 0,
        rim: 1.0,
        fresnel: 0.82,
        reflection: 0.65,
        caustic: 0.45,
        cursorLight: false,
        shadow: 1.15,
        dark: {
          tint: clamp(0.46 + op * 0.44, 0.36, 0.94),
          tintColor: "#131b31",
          borderColor: "#ffffff",
          borderAlpha: 0.22,
        },
      };
      break;
    }
    case "input": {
      tint = clamp(op * 0.58 + 0.18, 0.08, 0.88);
      blur = clamp(Math.max(2, userBlur * 0.45), 0, 14);
      optics = {
        outlineColor: "#000000",
        outlineAlpha: 0.08,
        outlineWidth: 0.75,
        borderColor: "#ffffff",
        borderAlpha: 0.68,
        borderWidth: 1,
        inner: 0.25,
        reflection: 0.35,
        caustic: 0.28,
        rim: 0.85,
        mirror: 0.35,
        saturation: 1.65,
        cursorLight: !still,
        shadow: 0.8,
        shadowSoftness: 3.8,
        shadowOffset: 1.6,
        shadowFlush: true,
        dark: {
          tint: clamp(op * 0.5 + 0.22, 0.18, 0.86),
          tintColor: "#151e34",
          borderColor: "#ffffff",
          borderAlpha: 0.22,
          outlineColor: "#000000",
          outlineAlpha: 0.22,
        },
      };
      break;
    }
    case "button": {
      tint = clamp(op * 0.42 + 0.1, 0.04, 0.65);
      blur = clamp(userBlur * 0.25, 0, 8);
      swell = !still;
      pull = !still;
      optics = {
        bendMode: "edge",
        borderColor: "#ffffff",
        borderAlpha: 0.56,
        borderWidth: 1,
        dispersion: 0.14,
        rim: 1.0,
        fresnel: 1.0,
        caustic: 0.85,
        reflection: 0.85,
        mirror: 0.8,
        saturation: 1.45,
        cursorLight: !still,
        shadow: 0.85,
        dark: {
          tint: clamp(op * 0.38 + 0.16, 0.1, 0.68),
          tintColor: "#18223a",
          borderColor: "#ffffff",
          borderAlpha: 0.24,
        },
      };
      break;
    }
    case "bar":
    case "toast": {
      tint = clamp(op * 0.65 + (theme === "dark" ? 0.2 : 0.14), 0.08, 0.9);
      blur = clamp(Math.max(2, userBlur * 0.55 + 2), 0, 18);
      optics = {
        bendMode: "bezel",
        refraction: 1.55,
        dispersion: 0.42,
        rimShine: 0.75,
        saturation: 1.55,
        borderColor: "#ffffff",
        borderAlpha: 0.62,
        borderWidth: 1,
        cursorLight: !still,
        shadow: 1.0,
        dark: {
          tint: clamp(op * 0.62 + 0.28, 0.2, 0.92),
          tintColor: "#121a30",
          borderColor: "#ffffff",
          borderAlpha: 0.22,
        },
      };
      break;
    }
  }

  return {
    tint,
    blur,
    optics,
    swell,
    pull,
  };
}
