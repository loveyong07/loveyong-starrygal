import { useEffect, useRef, useState } from "react";
import { BRAND } from "@/lib/brand";
import {
  visibleBackground,
  WALLPAPER_REF,
  type Appearance,
} from "./appearance";
import {
  loadAppearance,
  loadAppearanceWallpaper,
  saveAppearance,
  savePreviewWallpaper,
} from "./library";

export type WallpaperControls = {
  customUrl: string;
  loading: boolean;
  saving: boolean;
  error: string;
  choose: (file: File) => Promise<void>;
};

export function useStudioAppearance() {
  const [appearance, setAppearance] = useState(loadAppearance);
  const initialImage = useRef(appearance.wallpaper);
  const [customUrl, setCustomUrl] = useState("");
  const [loading, setLoading] = useState(Boolean(initialImage.current));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const writing = useRef(false);

  useEffect(() => {
    const value = initialImage.current;
    if (!value) return;
    let active = true;
    void loadAppearanceWallpaper(value).then((url) => {
      if (!active) return;
      // A slow first read must not replace an image picked in the meantime.
      setCustomUrl((current) => current || url);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  function adjustAppearance(patch: Partial<Appearance>) {
    if (writing.current) return;
    try {
      setAppearance(saveAppearance(patch));
      setError("");
    } catch {
      setError("无法保存设置。原记录已保留，请检查本机存储空间和权限。");
    }
  }

  async function choose(file: File) {
    if (writing.current) return;
    writing.current = true;
    setSaving(true);
    setError("");
    try {
      const url = await savePreviewWallpaper(file);
      setAppearance((current) => ({
        ...current,
        wallpaper: WALLPAPER_REF,
        backgroundMode: "custom",
      }));
      setCustomUrl(url);
      setLoading(false);
    } catch {
      setError("未能更换背景。请检查图片格式和本机可用空间。");
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  const background = visibleBackground(appearance.backgroundMode, customUrl);
  const wallpaperUrl =
    background === "stock"
      ? BRAND.wallpaper
      : background === "custom"
        ? customUrl
        : "";

  return {
    appearance,
    adjustAppearance,
    background,
    wallpaperUrl,
    wallpaper: { customUrl, loading, saving, error, choose },
  };
}
