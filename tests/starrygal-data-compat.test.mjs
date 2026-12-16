import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import {
  defaultAppearance,
  resetAppearance,
  visibleBackground,
} from "../src/features/galgame/appearance.ts";
import { visitPatch } from "../src/features/galgame/model.ts";

// Use the real application library in both modes. Only the Tauri/SQLite
// transport is replaced; no installed profile, native service or network.
const moduleSource = (src) => ({
  url: "data:text/javascript," + encodeURIComponent(src),
  shortCircuit: true,
});
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes("/features/galgame/library.ts?")) {
      if (specifier === "@tauri-apps/api/core")
        return moduleSource(
          "export const isTauri = () => " +
            context.parentURL.endsWith("?desktop"),
        );
      if (specifier === "@/lib/db")
        return moduleSource(
          [
            "gameCreate",
            "gameDelete",
            "gameUpdate",
            "gamesList",
            "gamesTagsGet",
            "tagsList",
            "settingsGet",
            "settingsGetAll",
            "settingsSet",
            "settingsDelete",
            "syncAssetScope",
          ]
            .map(
              (name) =>
                `export const ${name} = (...args) => globalThis.fixtureDb.${name}(...args);`,
            )
            .join("\n"),
        );
      if (specifier === "./model" || specifier === "./appearance")
        return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
});
const browser = await import("../src/features/galgame/library.ts?browser");
const native = await import("../src/features/galgame/library.ts?desktop");
hooks.deregister();

const storageDescriptor = Object.getOwnPropertyDescriptor(
  globalThis,
  "localStorage",
);
const local = new Map();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (k) => local.get(k) ?? null,
    setItem: (k, value) => local.set(k, String(value)),
  },
});
beforeEach(() => local.clear());
after(() => {
  delete globalThis.fixtureDb;
  if (storageDescriptor)
    Object.defineProperty(globalThis, "localStorage", storageDescriptor);
  else delete globalThis.localStorage;
});

// Constants are deliberately spelled like the deployed 0.5.0 release.
const prefs = "galgame.studio.appearance.v1";
const library = "galgame.preview.library.v1";
const imageRef = "preview-media://wallpaper";
const inlineImage =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const oldStyle = {
  palette: "rose",
  themeMode: "system",
  opacity: 0,
  blur: 0,
  wallpaperOpacity: 73,
  contentOpacity: 0,
  particles: false,
  reduceMotion: true,
  wallpaper: "",
  legacyExtension: { customColors: ["#3a6470"], enabled: false },
};
const localGame = {
  id: 7,
  title: "樱花里",
  source: "local",
  favorite: 1,
  status: "completed",
  installPath: "D:/Library/Cherry",
  exePath: "D:/Library/Cherry/game.exe",
  savePath: "D:/Saves/Cherry",
  notes: "二周目",
  playTimeSeconds: 7321,
  createdAt: "2026-12-01T00:00:00Z",
  sessionCount: 23,
  customCoverPath: inlineImage,
};
const steamGame = {
  id: 19,
  title: "晴海",
  source: "steam",
  steamAppId: "12345",
  favorite: 0,
  installPath: "D:/Steam/Sea",
  playTimeSeconds: 611,
  customCoverPath: "D:/Art/sea.png",
  previousClient: { achievements: 4 },
  tags: ["RPG", "rpg"],
};
const unknownGame = { id: 20, unsupportedFormat: { version: 9 } };

test("Windows profile identity, upgrade identity and SQLite URL are stable", () => {
  const source = (file) =>
    readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const config = JSON.parse(source("src-tauri/tauri.conf.json"));
  assert.equal(config.identifier, "top.loveyong.opengal");
  assert.equal(config.productName, "StarryGal");
  assert.equal(
    config.bundle.windows.wix.upgradeCode,
    "3A103816-43E1-442A-A93F-F2BAE3496ACD",
  );
  assert.equal(config.bundle.windows.nsis.installMode, "currentUser");
  assert.match(
    source("src/lib/db.ts"),
    /DB_URL\s*=\s*['"]sqlite:galgame\.db['"]/,
  );
  assert.match(
    source("src-tauri/src/commands/mod.rs"),
    /DB_URL: &str = "sqlite:galgame\.db"/,
  );
});

test("fresh profiles start white, while existing non-custom profiles retain the original artwork", () => {
  assert.equal(browser.desktop, false);
  assert.deepEqual(browser.loadAppearance(), defaultAppearance);
  assert.equal(browser.loadAppearance().backgroundMode, "white");
  assert.equal(local.size, 0);
  browser.saveAppearance({ palette: "lilac" });
  assert.equal(browser.loadAppearance().backgroundMode, "white");
  local.set(prefs, JSON.stringify(oldStyle));
  assert.equal(browser.loadAppearance().backgroundMode, "stock");
  browser.saveAppearance({ palette: "blue" });
  assert.equal(browser.loadAppearance().backgroundMode, "stock");
  assert.deepEqual(JSON.parse(local.get(prefs)), {
    ...oldStyle,
    palette: "blue",
  });
});

test("the old URI and inline wallpaper survive material changes, toggles and reset", () => {
  for (const wallpaper of [imageRef, inlineImage]) {
    const raw = JSON.stringify({ ...oldStyle, wallpaper });
    local.set(prefs, raw);
    const current = browser.loadAppearance();
    assert.equal(current.backgroundMode, "custom");
    assert.equal(current.wallpaper, wallpaper);
    assert.equal(local.get(prefs), raw, "startup never rewrites preferences");
    for (const backgroundMode of ["white", "stock", "custom"]) {
      browser.saveAppearance({ backgroundMode });
      assert.deepEqual(JSON.parse(local.get(prefs)), {
        ...oldStyle,
        wallpaper,
        backgroundMode,
      });
    }
    browser.saveAppearance(resetAppearance(browser.loadAppearance()));
    assert.equal(browser.loadAppearance().backgroundMode, "white");
    assert.equal(browser.loadAppearance().wallpaper, wallpaper);
    browser.saveAppearance({ wallpaper: "blob:ephemeral" });
    assert.equal(browser.loadAppearance().wallpaper, wallpaper);
    assert.deepEqual(
      JSON.parse(local.get(prefs)).legacyExtension,
      oldStyle.legacyExtension,
    );
  }
});

test("missing/corrupt media safely falls back without rewriting a preference or fetching external URLs", async () => {
  const raw = JSON.stringify({ ...oldStyle, wallpaper: imageRef });
  local.set(prefs, raw);
  const current = browser.loadAppearance();
  const missing = await browser.loadAppearanceWallpaper(current.wallpaper);
  assert.equal(visibleBackground(current.backgroundMode, missing), "white");
  assert.equal(browser.loadAppearance().backgroundMode, "custom");
  assert.equal(local.get(prefs), raw);
  assert.equal(
    await browser.loadAppearanceWallpaper("https://example.invalid/file.png"),
    "",
  );
  assert.equal(visibleBackground("custom", "blob:restored"), "custom");
  await assert.rejects(
    browser.savePreviewWallpaper(new Blob([], { type: "image/png" })),
  );
  await assert.rejects(
    browser.savePreviewWallpaper(new Blob(["x"], { type: "text/plain" })),
  );
  assert.equal(local.get(prefs), raw);
});

test("unreadable records are never replaced by defaults during an edit", async () => {
  for (const malformed of ["{broken", "[]", "null"]) {
    local.set(prefs, malformed);
    assert.deepEqual(browser.loadAppearance(), defaultAppearance);
    assert.throws(() => browser.saveAppearance({ opacity: 80 }));
    assert.equal(local.get(prefs), malformed);
  }
  local.set(library, "{broken");
  await assert.rejects(browser.addGame({ title: "新故事", installPath: "." }));
  assert.equal(local.get(library), "{broken");
});

test("browser edits preserve old saves, unsupported rows, private fields and unrelated library preferences", async () => {
  const raw = JSON.stringify([localGame, steamGame, unknownGame]);
  local.set(library, raw);
  local.set("opengal.library.view", "list");
  local.set("opengal.touchgal.token", "fixture-only");
  const [first, second] = await browser.listGames();
  assert.equal(first.customCoverPath, inlineImage);
  assert.equal(second.steamAppId, "12345");
  browser.saveAppearance({ backgroundMode: "stock" });
  assert.equal(local.get(library), raw);
  await browser.updateGame(19, { favorite: 1 });
  const [kept, updated, opaque] = JSON.parse(local.get(library));
  assert.deepEqual(kept, localGame);
  assert.deepEqual(opaque, unknownGame);
  assert.deepEqual(updated, {
    ...steamGame,
    favorite: 1,
    updatedAt: updated.updatedAt,
  });
  const added = await browser.addGame({ title: "新故事", installPath: "." });
  assert.equal(added.id, 21);
  await browser.removeGame(added.id);
  assert.deepEqual(JSON.parse(local.get(library)), [kept, updated, opaque]);
  assert.equal(local.get("opengal.library.view"), "list");
  assert.equal(local.get("opengal.touchgal.token"), "fixture-only");
});

test("Tauri game visits patch only changed metadata; favorites do not rewrite Steam, covers or extensions", async () => {
  assert.equal(native.desktop, true);
  const extras = {
    source: "steam",
    steamAppId: "12345",
    customCoverPath: steamGame.customCoverPath,
    previousClient: steamGame.previousClient,
    untranslated: ["x"],
  };
  const settings = new Map([
    ["opengal.game.19", JSON.stringify(extras)],
    ["opengal.touchgal.token", "fixture-only"],
  ]);
  const coreWrites = [],
    settingsWrites = [];
  globalThis.fixtureDb = {
    gamesList: async () => [localGame, steamGame],
    gamesTagsGet: async () => [[19, 1]],
    tagsList: async () => [{ id: 1, name: "RPG" }],
    syncAssetScope: async () => 0,
    settingsGetAll: async () =>
      [...settings].map(([key, value]) => ({ key, value })),
    settingsGet: async (key) => settings.get(key) ?? null,
    settingsSet: async (key, value) => {
      settingsWrites.push(key);
      settings.set(key, value);
    },
    gameUpdate: async (id, patch) => {
      coreWrites.push([id, patch]);
      return { ...steamGame, ...patch };
    },
  };
  const [first, second] = await native.listGames();
  assert.equal(first.savePath, localGame.savePath);
  assert.equal(second.steamAppId, "12345");
  assert.deepEqual(second.tags, ["RPG"]);
  assert.equal(settingsWrites.length, 0);
  await native.updateGame(19, { favorite: 1 });
  assert.equal(settingsWrites.length, 0);
  const visitedAt = "2026-12-16T01:02:03.000Z";
  const visited = await native.updateGame(19, visitPatch(second, visitedAt));
  assert.equal(visited.playTimeSeconds, steamGame.playTimeSeconds);
  assert.deepEqual(settingsWrites, ["opengal.game.19"]);
  assert.deepEqual(JSON.parse(settings.get("opengal.game.19")), {
    ...extras,
    visitedAt,
  });
  assert.equal(settings.get("opengal.touchgal.token"), "fixture-only");
  assert.deepEqual(coreWrites, [
    [19, { favorite: 1 }],
    [19, { status: "playing" }],
  ]);
  settings.set("opengal.game.19", "{broken");
  await assert.rejects(native.updateGame(19, visitPatch(second, visitedAt)));
  assert.equal(settings.get("opengal.game.19"), "{broken");
  assert.equal(coreWrites.length, 2);
});
