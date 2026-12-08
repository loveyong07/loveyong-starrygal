import { useLiquidGlassContext } from "./LiquidGlassContext";
import { useLiquidGlassCore } from "./loader";

export function LiquidGlassLens({
  value,
  disabled = false,
  externalSwipe = false,
}: {
  value: string;
  disabled?: boolean;
  externalSwipe?: boolean;
}) {
  const core = useLiquidGlassCore();
  const { appearance } = useLiquidGlassContext();
  if (!core || disabled || appearance.reduceMotion) return null;
  const { GlassLens } = core;
  return (
    <GlassLens
      value={value}
      disabled={disabled || appearance.reduceMotion}
      externalSwipe={externalSwipe}
    />
  );
}
