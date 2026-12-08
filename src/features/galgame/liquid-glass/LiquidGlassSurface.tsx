import type {
  GlassDroplet,
  GlassMaterial,
  GlassOptics,
} from "@/lib/liquid-glass/core/glass-layer";
import {
  resolveGlassParams,
  type LiquidGlassVariant,
} from "@/lib/liquid-glass/optics";
import { useLiquidGlassContext } from "./LiquidGlassContext";
import { useLiquidGlassCore } from "./loader";

export function LiquidGlassSurface({
  variant = "button",
  material = "clear",
  tint,
  blur,
  pull,
  swell,
  droplet,
  live = false,
  slack,
  disabled = false,
  optics,
}: {
  variant?: LiquidGlassVariant;
  material?: GlassMaterial;
  tint?: number;
  blur?: number;
  pull?: boolean;
  swell?: boolean;
  droplet?: GlassDroplet;
  live?: boolean;
  slack?: number | { x?: number; y?: number; fixedWidth?: boolean };
  disabled?: boolean;
  optics?: GlassOptics;
}) {
  const core = useLiquidGlassCore();
  const { appearance, theme } = useLiquidGlassContext();
  if (!core || disabled) return null;

  const { GlassLayer } = core;
  const resolved = resolveGlassParams(variant, appearance, theme);
  const mergedOptics = optics
    ? { ...resolved.optics, ...optics }
    : resolved.optics;

  return (
    <GlassLayer
      material={material}
      tint={tint ?? resolved.tint}
      blur={blur ?? resolved.blur}
      swell={swell ?? resolved.swell}
      pull={pull ?? resolved.pull}
      droplet={droplet}
      live={live}
      slack={slack}
      optics={mergedOptics}
    />
  );
}
