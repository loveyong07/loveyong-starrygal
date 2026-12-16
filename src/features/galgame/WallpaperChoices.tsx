import { useRef } from "react";
import {
  CheckCircleIcon,
  ImageSquareIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { BRAND } from "@/lib/brand";
import type { Appearance, BackgroundMode } from "./appearance";
import { useLiquidGlassContext } from "./liquid-glass/LiquidGlassContext";
import { LiquidGlassLens } from "./liquid-glass/LiquidGlassLens";
import type { WallpaperControls } from "./useStudioAppearance";

export function WallpaperChoices({
  appearance,
  change,
  wallpaper,
  compact,
}: {
  appearance: Appearance;
  change: (value: Partial<Appearance>) => void;
  wallpaper: WallpaperControls;
  compact: boolean;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const { theme } = useLiquidGlassContext();
  const { customUrl, saving, loading, error, choose } = wallpaper;
  const hasImage = Boolean(appearance.wallpaper || customUrl);
  const missing =
    !loading &&
    !customUrl &&
    (hasImage || appearance.backgroundMode === "custom");
  const dark = theme === "dark";
  const options = [
    { mode: "white", label: dark ? "纯色" : "纯白", src: "" },
    { mode: "stock", label: "原版", src: BRAND.wallpaper },
    { mode: "custom", label: "自定义", src: customUrl },
  ] as const;

  function select(backgroundMode: BackgroundMode) {
    if (backgroundMode === "custom" && !customUrl) picker.current?.click();
    else change({ backgroundMode });
  }

  function status() {
    if (error) return error;
    if (saving) return "正在保存图片…";
    if (loading) return "正在读取上次选择的图片…";
    if (missing) return "图片暂时无法读取。已保留原设置，可重新选择图片。";
    if (
      appearance.backgroundMode !== "white" &&
      appearance.wallpaperOpacity === 0
    )
      return "图片当前不可见，请调高「背景不透明度」。";
    if (hasImage) return "切换背景或恢复默认，都不会删除自定义图片。";
    return "PNG、JPG 或 WebP，图片仅保存在本机。";
  }

  return (
    <section
      className="gg-background-controls"
      aria-label="背景设置"
      aria-busy={saving}
    >
      <div className="gg-background-heading">
        <h3>背景</h3>
        <p
          role="status"
          className={error || missing ? "is-warning" : undefined}
        >
          {status()}
        </p>
      </div>
      <div className="gg-background-actions">
        <div
          className="gg-background-options"
          role="group"
          aria-label="背景"
          data-glass-host=""
        >
          <LiquidGlassLens
            key={`${compact}-${theme}-${appearance.palette}`}
            value={appearance.backgroundMode}
            disabled={saving}
          />
          {options.map(({ mode, label, src }) => {
            const selected = appearance.backgroundMode === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={selected}
                disabled={saving}
                className={selected ? "selected" : ""}
                data-glass-option=""
                onClick={() => select(mode)}
              >
                {selected && (
                  <span
                    className="gg-lens-highlight"
                    data-glass-highlight=""
                    aria-hidden="true"
                  />
                )}
                <span className="gg-lens-label">
                  <span
                    className="gg-background-swatch"
                    data-mode={mode}
                    aria-hidden="true"
                  >
                    {src ? (
                      <img src={src} alt="" draggable={false} />
                    ) : (
                      mode === "custom" && <PlusIcon size={16} />
                    )}
                  </span>
                  {label}
                  {selected && (
                    <CheckCircleIcon
                      size={17}
                      weight="fill"
                      aria-hidden="true"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="gg-button gg-secondary gg-background-upload"
          onClick={() => picker.current?.click()}
          disabled={saving}
        >
          <ImageSquareIcon size={18} aria-hidden="true" />
          {hasImage ? "更换图片" : "选择图片"}
        </button>
        <input
          ref={picker}
          type="file"
          hidden
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void choose(file);
          }}
        />
      </div>
    </section>
  );
}
