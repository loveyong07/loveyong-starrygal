import { isTauri } from "@tauri-apps/api/core";
import {
  defaultAppearance,
  normalizeAppearance,
  WALLPAPER_REF,
  type Appearance,
} from "./appearance";
import {
  gameCreate,
  gameDelete,
  gameUpdate,
  gamesList,
  gamesTagsGet,
  tagsList,
  settingsGet,
  settingsGetAll,
  settingsSet,
  settingsDelete,
  syncAssetScope,
} from "@/lib/db";
import type { Game, GameInput, GamePatch } from "@/types/game";
import {
  extras,
  executableName,
  installFolder,
  normalizedPath,
  normalizeTags,
  statusOf,
  type GameExtras,
  type LibraryGame,
} from "./model";

export { isGameExecutable } from "./model";
export const titleFromPath = executableName;
export const folderFromPath = installFolder;
export const desktop = isTauri();
// Preserve the user's existing preview library when adopting the new project name.
const LIBRARY_KEY = "galgame.preview.library.v1";
const PREFS_KEY = "galgame.studio.appearance.v1";
const EXTRA_PREFIX = "opengal.game.";
const MEDIA_DB = "starrygal.preview.media.v1";
const MEDIA_STORE = "assets";
const COVER_REF = "preview-media://cover/";

let mediaDatabase: Promise<IDBDatabase> | null = null;
const mediaObjectUrls = new Map<string, string>();

function openMediaDatabase(): Promise<IDBDatabase> {
  if (!mediaDatabase) {
    mediaDatabase = new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new Error("当前环境不支持本地图片存储。"));
        return;
      }
      const request = indexedDB.open(MEDIA_DB, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(MEDIA_STORE))
          request.result.createObjectStore(MEDIA_STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        mediaDatabase = null;
        reject(request.error || new Error("无法打开本地图片存储。"));
      };
      request.onblocked = () => {
        mediaDatabase = null;
        reject(new Error("本地图片存储正在升级，请刷新页面后重试。"));
      };
    });
  }
  return mediaDatabase;
}

async function readMedia(key: string): Promise<Blob | undefined> {
  const database = await openMediaDatabase();
  return new Promise((resolve, reject) => {
    const request = database
      .transaction(MEDIA_STORE, "readonly")
      .objectStore(MEDIA_STORE)
      .get(key);
    request.onsuccess = () => resolve(request.result as Blob | undefined);
    request.onerror = () =>
      reject(request.error || new Error("图片读取失败。"));
  });
}

function revokeMediaUrl(key: string) {
  const previous = mediaObjectUrls.get(key);
  if (previous) URL.revokeObjectURL(previous);
  mediaObjectUrls.delete(key);
}

async function writeMedia(key: string, blob: Blob): Promise<void> {
  const database = await openMediaDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(MEDIA_STORE, "readwrite");
    transaction.objectStore(MEDIA_STORE).put(blob, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error || new Error("图片保存失败。"));
    transaction.onabort = () =>
      reject(transaction.error || new Error("图片保存失败。"));
  });
  revokeMediaUrl(key);
}

async function deleteMedia(key: string): Promise<void> {
  const database = await openMediaDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(MEDIA_STORE, "readwrite");
    transaction.objectStore(MEDIA_STORE).delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error || new Error("图片清理失败。"));
    transaction.onabort = () =>
      reject(transaction.error || new Error("图片清理失败。"));
  });
}

function mediaUrl(key: string, blob: Blob): string {
  const previous = mediaObjectUrls.get(key);
  if (previous) return previous;
  const url = URL.createObjectURL(blob);
  mediaObjectUrls.set(key, url);
  return url;
}

export async function savePreviewCover(
  gameId: number,
  image: Blob,
): Promise<string> {
  const key = `cover:${gameId}`;
  await writeMedia(key, image);
  return mediaUrl(key, image);
}

export async function clearPreviewCover(gameId: number): Promise<void> {
  const key = `cover:${gameId}`;
  await deleteMedia(key);
  revokeMediaUrl(key);
}

async function optimizeWallpaperBlob(image: Blob): Promise<Blob> {
  if (
    typeof createImageBitmap !== "function" ||
    typeof document === "undefined"
  ) {
    return image;
  }
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(image);
    const maxEdge = 2560;
    const { width, height } = bitmap;
    if (width <= maxEdge && height <= maxEdge) return image;
    const scale = maxEdge / Math.max(width, height);
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext("2d");
    if (!context) return image;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    const converted = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.9),
    );
    return converted && converted.size > 0 ? converted : image;
  } catch {
    return image;
  } finally {
    bitmap?.close();
  }
}

export {
  defaultAppearance,
  resolveThemeMode,
  type Appearance,
  type ThemeMode,
} from "./appearance";

export function loadAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return normalizeAppearance(raw === null ? null : JSON.parse(raw));
  } catch {
    return { ...defaultAppearance };
  }
}

// Only replace explicitly changed properties. Old clients, experimental builds
// and newer clients may have fields this build doesn't understand.
function mergeRecord(raw: string | null, patch: object): string {
  const previous: unknown = raw === null ? {} : JSON.parse(raw);
  if (!previous || typeof previous !== "object" || Array.isArray(previous))
    throw new Error("已有设置格式异常，未覆盖原记录。");
  return JSON.stringify({ ...previous, ...patch });
}

export function saveAppearance(patch: Partial<Appearance>): Appearance {
  const raw = localStorage.getItem(PREFS_KEY);
  // The upload transaction owns the durable wallpaper reference. An ordinary
  // style patch (including "reset") must never clear it or persist a blob URL.
  const { wallpaper: _wallpaper, ...style } = patch;
  const saved = mergeRecord(
    raw,
    raw === null ? { ...defaultAppearance, ...style } : style,
  );
  localStorage.setItem(PREFS_KEY, saved);
  return normalizeAppearance(JSON.parse(saved));
}

async function checkWallpaper(url: string): Promise<void> {
  const preview = new Image();
  preview.src = url;
  await preview.decode();
}

export async function loadAppearanceWallpaper(value: string): Promise<string> {
  if (!value) return "";
  try {
    if (value === WALLPAPER_REF) {
      const blob = await readMedia("wallpaper");
      if (!blob) return "";
      const url = mediaUrl("wallpaper", blob);
      await checkWallpaper(url);
      return url;
    }
    // Read legacy data URLs in place. Never rewrite a preference on launch:
    // an asynchronous migration could undo a more recent slider or mode change.
    if (normalizeAppearance({ wallpaper: value }).wallpaper !== value)
      return "";
    await checkWallpaper(value);
    return value;
  } catch {
    return "";
  }
}

export async function savePreviewWallpaper(image: Blob): Promise<string> {
  if (
    !image.size ||
    !["image/png", "image/jpeg", "image/webp"].includes(image.type)
  )
    throw new Error("请选择有效的 PNG、JPG 或 WebP 图片。");

  const optimized = await optimizeWallpaperBlob(image);
  const url = URL.createObjectURL(optimized);
  try {
    // A file extension and MIME type do not establish that the image decodes.
    // Never overwrite a valid cached wallpaper with a corrupt upload.
    await checkWallpaper(url);
    const db = await openMediaDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, "readwrite");
      const put = tx.objectStore(MEDIA_STORE).put(optimized, "wallpaper");
      let previous: string | null;
      let written: string | undefined;
      // Keep the write abortable until localStorage accepts the reference.
      put.onsuccess = () => {
        try {
          previous = localStorage.getItem(PREFS_KEY);
          const next = mergeRecord(previous, {
            backgroundMode: "custom",
            wallpaper: WALLPAPER_REF,
          });
          localStorage.setItem(PREFS_KEY, next);
          written = next;
        } catch (error) {
          tx.abort();
          reject(error);
        }
      };
      tx.onabort = () => {
        // A late disk/quota failure may happen after the put succeeded.
        // Roll back only our own write, never a newer change from another tab.
        try {
          if (
            written !== undefined &&
            localStorage.getItem(PREFS_KEY) === written
          ) {
            if (previous === null) localStorage.removeItem(PREFS_KEY);
            else localStorage.setItem(PREFS_KEY, previous);
          }
        } catch (error) {
          reject(error);
          return;
        }
        reject(tx.error || new Error("图片保存失败。"));
      };
      tx.oncomplete = () => resolve();
    });
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  revokeMediaUrl("wallpaper");
  mediaObjectUrls.set("wallpaper", url);
  return url;
}

export async function readPreference(key: string): Promise<string | null> {
  if (desktop) return settingsGet("opengal." + key);
  try {
    return localStorage.getItem("opengal." + key);
  } catch {
    return null;
  }
}
export async function writePreference(
  key: string,
  value: string,
): Promise<void> {
  if (desktop) await settingsSet("opengal." + key, value);
  else localStorage.setItem("opengal." + key, value);
}

function normalizeGame(game: Game, value: unknown = game): LibraryGame {
  const extra = extras(value);
  const normalized = {
    ...game,
    ...extra,
    favorite: game.favorite === 1 ? 1 : 0,
    playTimeSeconds: Number.isFinite(game.playTimeSeconds)
      ? game.playTimeSeconds
      : 0,
  };
  return { ...normalized, status: statusOf(normalized) };
}
// Keep unknown records opaque. Opening a future/partially damaged library
// must not turn the next edit into "replace everything with visible games".
function readPreviewRows(): unknown[] {
  const raw = localStorage.getItem(LIBRARY_KEY);
  const rows: unknown = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(rows)) throw new Error("游戏库格式异常，未覆盖原记录。");
  return rows;
}

function isPreviewGame(value: unknown): value is Game {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<Game>;
  return (
    typeof item.id === "number" &&
    typeof item.title === "string" &&
    typeof item.installPath === "string"
  );
}

function savePreviewGame(game: LibraryGame, patch?: Patch) {
  const rows = readPreviewRows();
  const stored = {
    ...game,
    ...(game.customCoverPath?.startsWith("blob:")
      ? { customCoverPath: COVER_REF + game.id }
      : {}),
  };
  if (!patch) {
    if (rows.some((row) => (row as { id?: unknown } | null)?.id === game.id))
      throw new Error("游戏编号已存在，请重新载入游戏库。");
    rows.push(stored);
  } else {
    const index = rows.findIndex(
      (row) => isPreviewGame(row) && row.id === game.id,
    );
    const previous = rows[index];
    if (!isPreviewGame(previous)) throw new Error("这部游戏已不在游戏库中。");
    const changes = Object.fromEntries(
      Object.entries(stored).filter(
        ([key]) =>
          key === "updatedAt" ||
          Object.prototype.hasOwnProperty.call(patch, key),
      ),
    );
    rows[index] = { ...previous, ...changes };
  }
  localStorage.setItem(LIBRARY_KEY, JSON.stringify(rows));
}

async function hydratePreviewMedia(
  games: LibraryGame[],
): Promise<LibraryGame[]> {
  // Inline 0.x covers already render via coverSrc. Don't migrate or rewrite
  // the entire library (including unknown records) as a side effect of reading.
  return Promise.all(
    games.map(async (game) => {
      if (game.customCoverPath !== COVER_REF + game.id) return game;
      const key = `cover:${game.id}`;
      const blob = await readMedia(key).catch(() => undefined);
      return blob ? { ...game, customCoverPath: mediaUrl(key, blob) } : game;
    }),
  );
}

export async function listGames(): Promise<LibraryGame[]> {
  if (!desktop)
    return hydratePreviewMedia(
      readPreviewRows()
        .filter(isPreviewGame)
        .map((game) => normalizeGame(game)),
    );
  const [games, links, tags, settings] = await Promise.all([
    gamesList(),
    gamesTagsGet(),
    tagsList(),
    settingsGetAll(),
    syncAssetScope().catch(() => 0),
  ]);
  const names = new Map(tags.map((tag) => [tag.id, tag.name]));
  const perGame = new Map<number, string[]>();
  for (const [gameId, tagId] of links) {
    const name = names.get(tagId);
    if (name) perGame.set(gameId, [...(perGame.get(gameId) || []), name]);
  }
  const extraValues = new Map(
    settings
      .filter((setting) => setting.key.startsWith(EXTRA_PREFIX))
      .map((setting) => [
        Number(setting.key.slice(EXTRA_PREFIX.length)),
        setting.value,
      ]),
  );
  return games.map((game) => {
    let value = {};
    try {
      value = JSON.parse(extraValues.get(game.id) || "{}");
    } catch {
      /* Keep core records readable. */
    }
    return normalizeGame(game, {
      ...extras(value),
      tags: perGame.get(game.id) || [],
    });
  });
}

type Input = Omit<GameInput, "tags"> & Partial<GameExtras>;
type Patch = Omit<GamePatch, "tags"> & Partial<GameExtras>;

export async function addGame(input: Input): Promise<LibraryGame> {
  const title = input.title.trim();
  if (!title) throw new Error("请填写游戏的正确名称。");
  const existing = await listGames();
  if (
    existing.some(
      (game) =>
        (input.installPath !== "." &&
          normalizedPath(game.installPath) ===
            normalizedPath(input.installPath)) ||
        (input.exePath &&
          game.exePath &&
          normalizedPath(game.exePath) === normalizedPath(input.exePath)),
    )
  ) {
    throw new Error("这部游戏已经在收藏中了。");
  }
  const extra = extras(input);
  const {
    tags: _tags,
    videoUrl: _video,
    videoOverride: _videoOverride,
    screenshots: _screenshots,
    customCoverPath: _customCover,
    visitedAt: _visit,
    source: _source,
    steamAppId: _steam,
    touchgalId: _touchgalId,
    touchgalUrl: _touchgalUrl,
    sourceTitle: _sourceTitle,
    communityRating: _communityRating,
    communityRatingCount: _communityRatingCount,
    ...core
  } = input;
  if (desktop) {
    const game = await gameCreate({ ...core, title, tagNames: extra.tags });
    await settingsSet(EXTRA_PREFIX + game.id, JSON.stringify(extra));
    return normalizeGame(game, extra);
  }
  const now = new Date().toISOString();
  const game: Game = {
    id:
      readPreviewRows().reduce<number>((max, row) => {
        const id = (row as { id?: unknown } | null)?.id;
        return typeof id === "number" && Number.isSafeInteger(id)
          ? Math.max(max, id)
          : max;
      }, 0) + 1,
    title,
    originalTitle: input.originalTitle || null,
    developer: input.developer || null,
    releaseDate: input.releaseDate || null,
    status: input.status || "unplayed",
    rating: input.rating ?? null,
    favorite: 0,
    coverPath: input.coverPath || null,
    description: input.description || null,
    installPath: input.installPath,
    exePath: input.exePath || null,
    launchArgs: input.launchArgs || null,
    workdir: null,
    savePath: null,
    playTimeSeconds: 0,
    lastPlayedAt: null,
    notes: null,
    vndbId: null,
    bangumiId: null,
    createdAt: now,
    updatedAt: now,
  };
  const complete = normalizeGame(game, extra);
  savePreviewGame(complete);
  return complete;
}

export async function updateGame(
  id: number,
  patch: Patch,
): Promise<LibraryGame> {
  const games = await listGames();
  const original = games.find((game) => game.id === id);
  if (!original) throw new Error("这部游戏已不在游戏库中。");
  const nextExtra = extras({ ...original, ...patch });
  if (desktop) {
    const {
      tags,
      videoUrl: _video,
      videoOverride: _videoOverride,
      screenshots: _screenshots,
      customCoverPath: _customCover,
      visitedAt: _visit,
      source: _source,
      steamAppId: _steam,
      touchgalId: _touchgalId,
      touchgalUrl: _touchgalUrl,
      sourceTitle: _sourceTitle,
      communityRating: _communityRating,
      communityRatingCount: _communityRatingCount,
      ...core
    } = patch;
    // A visit, favorite or title change must not reset unrelated metadata
    // saved by an older launcher (notably Steam IDs and personal cover paths).
    const extraPatch = Object.fromEntries(
      Object.entries(nextExtra).filter(([key]) =>
        Object.prototype.hasOwnProperty.call(patch, key),
      ),
    );
    const settingsKey = EXTRA_PREFIX + id;
    const updatedSettings = Object.keys(extraPatch).length
      ? mergeRecord(await settingsGet(settingsKey), extraPatch)
      : null;
    const game = await gameUpdate(id, {
      ...core,
      ...(tags !== undefined
        ? { tags: [], tagNames: normalizeTags(tags) }
        : {}),
    });
    if (updatedSettings !== null)
      await settingsSet(settingsKey, updatedSettings);
    return normalizeGame(game, nextExtra);
  }
  const updated = normalizeGame(
    { ...original, ...patch, updatedAt: new Date().toISOString() },
    nextExtra,
  );
  savePreviewGame(updated, patch);
  return updated;
}

export async function removeGame(id: number) {
  if (desktop) {
    await gameDelete(id);
    await settingsDelete(EXTRA_PREFIX + id).catch(() => {});
  } else {
    const rows = readPreviewRows().filter(
      (row) => !isPreviewGame(row) || row.id !== id,
    );
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(rows));
    await clearPreviewCover(id).catch(() => {});
  }
}
