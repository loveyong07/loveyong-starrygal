// CI only. Exercise the *installed* Tauri app and its own WebView2 profile.
// No runtime dependencies, production flags or access to a developer's session.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { basename, dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as wait } from "node:timers/promises";

const title = "StarryGal CI · 海风";
const image =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const sha = (file) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");
const legacy = JSON.stringify({
  opacity: 47,
  blur: 9,
  wallpaperOpacity: 73,
  contentOpacity: 0,
  particles: false,
  reduceMotion: true,
  palette: "rose",
  themeMode: "dark",
  wallpaper: "preview-media://wallpaper",
  oldExtension: { keep: true },
}); // 0.5.0 had no backgroundMode key

// Runs inside the release-bundled UI. Never print data from the WebView.
async function inspectUI(mode, title, image, legacy) {
  const app = document.querySelector(".gg-app");
  if (
    !app?.querySelector(".gg-navigation") ||
    !app.querySelector(".gg-library-view") ||
    !window.__TAURI_INTERNALS__?.invoke ||
    app.clientWidth <= 0 ||
    app.clientHeight <= 0 ||
    app.querySelector(".gg-loading-library")
  )
    return "loading";
  const key = "galgame.studio.appearance.v1";
  const expect = (valid, reason) => {
    if (!valid) throw new Error(reason);
  };
  if (mode === "clean" || mode === "initialize") {
    expect(
      localStorage.getItem(key) === null,
      "Fresh profile already has preferences",
    );
    expect(
      app.querySelector(".gg-empty p"),
      "New profile did not open an empty library",
    );
    if (mode === "clean") {
      expect(
        app.dataset.background === "white" && app.dataset.theme === "light",
        "Unexpected new-user background",
      );
      expect(
        !app.querySelector(".gg-sidebar-foot")?.textContent.trim(),
        "Sidebar still shows a version",
      );
      return "white";
    }
    // Place old-format preferences and a real, decodable wallpaper in 0.5.0.
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open("starrygal.preview.media.v1", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("assets");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const png = new Blob(
      [Uint8Array.from(atob(image), (c) => c.charCodeAt(0))],
      { type: "image/png" },
    );
    await new Promise((resolve, reject) => {
      const tx = db.transaction("assets", "readwrite");
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      tx.objectStore("assets").put(png, "wallpaper");
    });
    db.close();
    localStorage.setItem(key, legacy);
    return "initialized";
  }

  expect(
    localStorage.getItem(key) === legacy,
    "Old preferences changed on startup",
  );
  expect(
    app.dataset.theme === "dark" &&
      app.dataset.palette === "rose" &&
      app.dataset.reduceMotion === "true" &&
      app.style.getPropertyValue("--gg-blur").trim() === "9px" &&
      Number(app.style.getPropertyValue("--gg-alpha")) === 0.47 &&
      Number(app.style.getPropertyValue("--gg-wallpaper-opacity")) === 0.73,
    "Saved style was not restored",
  );
  // Wait for both asynchronous SQLite hydration and IndexedDB resolution.
  if (
    !app
      .querySelector(".gg-collection-grid.is-list")
      ?.textContent.includes(title)
  )
    return "loading library";
  const blob = app.style
    .getPropertyValue("--gg-wallpaper")
    .match(/blob:[^"')\s]+/)?.[0];
  if (!blob) return "loading wallpaper";
  if (mode !== "baseline")
    expect(
      app.dataset.background === "custom",
      "Custom wallpaper not selected",
    );
  if (mode !== "baseline")
    expect(
      app.querySelector(".gg-recent-tile .gg-recent-name")?.textContent ===
        title && app.querySelector(".gg-collection-card.has-favorite"),
      "Recent game or favorite was not displayed",
    );
  const bytes = new Uint8Array(await (await fetch(blob)).arrayBuffer());
  expect(
    btoa(String.fromCharCode(...bytes)) === image,
    "Wallpaper bytes changed",
  );
  const preview = new Image();
  preview.src = blob;
  await preview.decode();
  return "library + custom";
}

// WebView2 on elevated hosts intentionally ignores the child environment
// starting with Runtime 150. CI calls this file at ordinary Medium integrity.
// https://learn.microsoft.com/microsoft-edge/webview2/concepts/security
function requireNormalUser() {
  const groups = spawnSync(
    join(process.env.SystemRoot, "System32", "whoami.exe"),
    ["/groups", "/fo", "csv", "/nh"],
    { encoding: "utf8", timeout: 10000, windowsHide: true },
  );
  assert.equal(
    groups.status,
    0,
    "Unable to determine runner process integrity",
  );
  const level = groups.stdout.match(/\bS-1-16-(\d+)\b/)?.[1];
  console.log("CI process integrity SID RID: " + (level || "unknown"));
  assert.equal(
    level,
    "8192",
    "Use a normal Medium-integrity runner process to launch WebView2",
  );
}

// Only inspect the exact app child, its direct WebView2 descendants, and the
// synthetic application-data folders. Never emit command lines or profile data.
function launchDiagnostics(child, exe, port, probe, stderr) {
  const id = child.pid;
  const dirs = [process.env.APPDATA, process.env.LOCALAPPDATA].map((root) =>
    join(root, "top.loveyong.opengal"),
  );
  const profile = {
    roamingCreated: existsSync(dirs[0]),
    localCreated: existsSync(dirs[1]),
    databaseCreated: dirs.some((path) => existsSync(join(path, "galgame.db"))),
    webviewFolderCreated: dirs.some(
      (path) =>
        existsSync(join(path, "EBWebView")) ||
        existsSync(join(path, "WebView2")),
    ),
  };
  const classify = /\b(panicked|panic|denied|fatal|error|HRESULT|WebView2)\b/gi;
  const hints = (stderr.match(classify) || []).map((x) => x.toLowerCase());
  const details = {
    pid: id,
    exited: child.exitCode,
    signal: child.signalCode,
    wantedFlags: { loopback: true, port },
    probe,
    profile,
    stderrBytes: Buffer.byteLength(stderr),
    stderrClass: [...new Set(hints)].slice(0, 8),
  };
  if (id) {
    const summary = [
      '$ErrorActionPreference="Stop";',
      "$p=Get-Process -Id " + id + " -ErrorAction SilentlyContinue;",
      '$title=if ($p -and $p.MainWindowTitle -match "^StarryGal") {"StarryGal"} elseif ($p -and $p.MainWindowTitle) {"non-StarryGal"} else {"none"};',
      '$wv=@(Get-CimInstance Win32_Process -Filter "ParentProcessId = ' +
        id +
        " AND Name = 'msedgewebview2.exe'\" | ForEach-Object {",
      '$fileVersion=if ($_.ExecutablePath) { (Get-Item -LiteralPath $_.ExecutablePath).VersionInfo.ProductVersion } else { "unavailable" };',
      '[pscustomobject]@{ pid=$_.ProcessId; session=$_.SessionId; runtime=$fileVersion; debugPortPresent=($_.CommandLine -match "--remote-debugging-port=' +
        port +
        '(\\D|$)"); syntheticUserData=($_.CommandLine -match "top\\.loveyong\\.opengal") }; });',
      "[pscustomobject]@{ hostSession=$p.SessionId; title=$title; desktop=[Environment]::UserInteractive; webviews=$wv } | ConvertTo-Json -Compress -Depth 4;",
    ].join(" ");
    const result = spawnSync(
      "pwsh.exe",
      ["-NoProfile", "-NonInteractive", "-Command", summary],
      { encoding: "utf8", timeout: 10000, windowsHide: true },
    );
    try {
      details.host = JSON.parse(result.stdout);
    } catch {
      details.hostDiagnosticsError = result.error?.code || result.status;
    }
  }
  console.log("CI startup diagnostics: " + JSON.stringify(details));
  console.log(
    "CI startup path classification: RUNNER_TEMP/" +
      basename(dirname(exe)) +
      "/StarryGal.exe",
  );
}

function appOrigin(raw) {
  try {
    const url = new URL(raw);
    if (url.username || url.password || url.port) return null;
    if (
      (["http:", "https:"].includes(url.protocol) &&
        url.hostname === "tauri.localhost") ||
      (url.protocol === "tauri:" && url.hostname === "localhost")
    ) {
      return url.protocol + "//" + url.hostname;
    }
  } catch {
    /* Browsing context not created yet. */
  }
  return null;
}
function isAppPage(url) {
  return appOrigin(url) !== null;
}
function isTransition(url) {
  return !url || url === "about:blank";
}
function isStarryTitle(title) {
  return typeof title === "string" && /^StarryGal(?:$|[ ·])/u.test(title);
}

// Serialized into one evaluation. Never run the inspection (which can write the
// old fixture) or exit command in any other document, even if it replaced the
// target between /json/list, WebSocket connection and execution.
async function inAppDocument(
  expectedOrigin,
  operation,
  appOrigin,
  isTransition,
  isStarryTitle,
  inspectUI,
  args,
) {
  function pageState() {
    if (isTransition(location.href)) return "provisional";
    if (appOrigin(location.href) !== expectedOrigin) return "foreign";
    if (
      document.readyState !== "complete" ||
      !isStarryTitle(document.title) ||
      !window.__TAURI_INTERNALS__?.invoke ||
      !document.querySelector(".gg-app .gg-library-view")
    )
      return "loading";
    return "ready";
  }
  const state = pageState();
  if (state !== "ready") return { state };
  if (operation === "ready") return { state, url: location.href };
  if (operation === "quit") {
    setTimeout(() => {
      if (pageState() === "ready")
        void window.__TAURI_INTERNALS__.invoke("app_quit");
    }, 150);
    return { state: "quitting" };
  }
  return { state: "inspected", value: await inspectUI(...args) };
}

function getGuardedExpression(expectedOrigin, operation, args) {
  return (
    "(" +
    inAppDocument.toString() +
    ")(" +
    JSON.stringify(expectedOrigin) +
    "," +
    JSON.stringify(operation) +
    "," +
    appOrigin.toString() +
    "," +
    isTransition.toString() +
    "," +
    isStarryTitle.toString() +
    "," +
    inspectUI.toString() +
    "," +
    JSON.stringify(args) +
    ")"
  );
}

// Bind an unused local test port for this child only, never attach to an
// existing desktop or arbitrary page. A missing WebView is a failure, not a skip.
async function launch(exe, mode) {
  const local = createServer().listen(0, "127.0.0.1");
  await once(local, "listening");
  const { port } = local.address();
  await new Promise((done) => local.close(done));
  const processStarted = Date.now();
  const child = spawn(exe, [], {
    cwd: dirname(exe),
    stdio: ["ignore", "ignore", "pipe"],
    windowsHide: true,
    env: {
      ...process.env,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
        "--remote-debugging-address=127.0.0.1 --remote-debugging-port=" + port,
    },
  });
  const base = "http://127.0.0.1:" + port;
  let childError;
  let stderr = "";
  child.on("error", (error) => {
    childError = error;
  });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr = (stderr + chunk).slice(-8192);
  });
  const probe = { hits: 0, failures: 0, lastFailure: null, lastTargets: [] };
  let socket;
  try {
    let target, pending, pendingKey;
    while (!target && Date.now() - processStarted < 60000) {
      if (childError) throw childError;
      assert.equal(
        child.exitCode,
        null,
        "Application exited before its WebView appeared",
      );
      let pages;
      try {
        const response = await fetch(base + "/json/list", {
          signal: AbortSignal.timeout(1500),
          redirect: "error",
        });
        if (!response.ok) throw new Error("cdp-http-" + response.status);
        const data = await response.json();
        assert(Array.isArray(data), "Unexpected DevTools target data");
        pages = data;
        probe.hits++;
        probe.lastTargets = pages.slice(0, 6).map((p) => ({
          type: [
            "page",
            "webview",
            "other",
            "iframe",
            "browser",
            "background_page",
          ].includes(p.type)
            ? p.type
            : "unknown",
          title: isStarryTitle(p.title)
            ? "StarryGal"
            : p.title
              ? "other"
              : "none",
          url: isAppPage(p.url)
            ? "app origin"
            : isTransition(p.url)
              ? "provisional"
              : "other",
        }));
      } catch (error) {
        probe.failures++;
        probe.lastFailure =
          error.cause?.code ||
          (/^cdp-http-[0-9]{3}$/.test(error.message)
            ? error.message
            : error.name);
      }
      const debuggable = (pages || []).filter(
        (p) =>
          typeof p.id === "string" &&
          typeof p.webSocketDebuggerUrl === "string",
      );
      assert(
        !debuggable.some(
          (p) =>
            (p.id === pending?.id || isStarryTitle(p.title)) &&
            !isAppPage(p.url) &&
            !isTransition(p.url),
        ),
        "WebView target navigated to a foreign origin",
      );
      const matches = debuggable.filter(
        (p) => isAppPage(p.url) && isStarryTitle(p.title),
      );
      const candidate = matches.length === 1 ? matches[0] : null;
      const key =
        candidate &&
        JSON.stringify([
          candidate.id,
          candidate.url,
          candidate.title,
          candidate.webSocketDebuggerUrl,
        ]);
      // The target list may get the new URL before its document or JS context.
      // Require two matching snapshots, then validate the committed document.
      if (key && key === pendingKey) target = candidate;
      if (candidate) pending = candidate;
      pendingKey = key;
      if (!target) await wait(300);
    }
    assert(target, "No stable installed StarryGal WebView2 target");
    const expectedOrigin = appOrigin(target.url);
    const ws = new URL(target.webSocketDebuggerUrl);
    assert.equal(ws.protocol, "ws:");
    assert(
      ["127.0.0.1", "localhost"].includes(ws.hostname) &&
        ws.port === String(port) &&
        ws.pathname.startsWith("/devtools/") &&
        !ws.username &&
        !ws.password,
    );
    // Use only loopback; trust the endpoint-reported path and no other host.
    ws.hostname = "127.0.0.1";
    socket = new WebSocket(ws);
    await once(socket, "open", { signal: AbortSignal.timeout(10000) });
    console.log(
      "CI native WebView2 connected: pid=" +
        child.pid +
        " port=" +
        port +
        " origin=" +
        expectedOrigin,
    );
    let id = 0;
    function evaluate(expression) {
      return new Promise((resolve, reject) => {
        const seq = ++id;
        const timeout = setTimeout(
          () => finish(new Error("WebView2 response timed out")),
          10000,
        );
        function finish(error, result) {
          clearTimeout(timeout);
          socket.removeEventListener("message", receive);
          socket.removeEventListener("close", closed);
          if (error) reject(error);
          else resolve(result);
        }
        function closed() {
          finish(new Error("Installed WebView closed unexpectedly"));
        }
        function receive(frame) {
          let message;
          try {
            message = JSON.parse(frame.data);
          } catch {
            finish(new Error("Invalid WebView response"));
            return;
          }
          if (message.id !== seq) return;
          const exception = message.result?.exceptionDetails;
          if (
            message.error &&
            /(?:cannot find (?:default )?(?:execution )?context|execution context (?:was )?destroyed|inspected target navigated)/i.test(
              message.error.message || "",
            )
          ) {
            // Only an explicit DevTools context-loss response is transient.
            finish(null, { state: "reloading" });
          } else if (message.error || exception) {
            finish(
              new Error(
                exception?.exception?.description ||
                  "WebView2 assertion failed",
              ),
            );
          } else {
            finish(null, message.result?.result?.value);
          }
        }
        socket.addEventListener("message", receive);
        socket.addEventListener("close", closed);
        try {
          socket.send(
            JSON.stringify({
              id: seq,
              method: "Runtime.evaluate",
              params: { expression, returnByValue: true, awaitPromise: true },
            }),
          );
        } catch (error) {
          finish(error);
        }
      });
    }
    const expectState = (result) => {
      assert(
        result?.state !== "foreign",
        "WebView navigated to a foreign origin",
      );
      assert(
        [
          "loading",
          "provisional",
          "reloading",
          "ready",
          "inspected",
          "quitting",
        ].includes(result?.state),
        "Unexpected installed WebView readiness response",
      );
      return result;
    };
    // Verify two live observations near one another. The target could already
    // have reported a URL while its top document is still about:blank.
    const guarded = (operation) =>
      evaluate(
        getGuardedExpression(expectedOrigin, operation, [
          mode,
          title,
          image,
          legacy,
        ]),
      ).then(expectState);
    let previousUrl = null;
    let stable = false;
    const readyDeadline = Date.now() + 45000;
    while (Date.now() < readyDeadline) {
      const result = await guarded("ready");
      const url = result.state === "ready" ? result.url : null;
      if (url && url === previousUrl) {
        stable = true;
        break;
      }
      previousUrl = url;
      probe.document = result.state;
      await wait(300);
    }
    assert(stable, "Installed WebView did not reach a stable app document");
    const expected =
      { initialize: "initialized", clean: "white" }[mode] || "library + custom";
    let observed;
    const deadline = Date.now() + 45000;
    do {
      const result = await guarded("inspect");
      observed = result.state === "inspected" ? result.value : result.state;
      if (observed === expected) break;
      await wait(350);
    } while (Date.now() < deadline);
    assert.equal(
      observed,
      expected,
      "Installed UI did not hydrate; last state: " + observed,
    );
    // Keep the existing 10-second startup stability check and allow the real
    // application to commit its data by exiting via its own quit command.
    await wait(Math.max(1000, 10000 - (Date.now() - processStarted)));
    assert.equal(child.exitCode, null, "Application exited during startup");
    assert.equal(
      (await guarded("quit")).state,
      "quitting",
      "App document not ready to exit",
    );
    if (child.exitCode === null)
      await once(child, "exit", { signal: AbortSignal.timeout(20000) });
    assert.equal(
      child.exitCode,
      0,
      "Installed application failed to exit successfully",
    );
    await wait(1200);
    console.log(
      mode +
        ": installed WebView2 rendered " +
        observed +
        " and exited normally after " +
        (Date.now() - processStarted) +
        " ms.",
    );
  } catch (error) {
    launchDiagnostics(child, exe, port, probe, stderr);
    throw error;
  } finally {
    socket?.close();
    if (child.exitCode === null) child.kill();
  }
}

function openProfile(roaming, local) {
  const paths = [roaming, local]
    .map((dir) => join(dir, "galgame.db"))
    .filter(existsSync);
  assert.equal(
    paths.length,
    1,
    "Expected one real application-created database",
  );
  return paths[0];
}

function withDb(path, action) {
  assert(existsSync(path), "No database created by the app");
  const db = new DatabaseSync(path);
  try {
    assert.deepEqual(
      db
        .prepare(
          "SELECT version FROM _sqlx_migrations WHERE success = 1 ORDER BY version",
        )
        .all()
        .slice(0, 3)
        .map((row) => row.version),
      [1, 2, 3],
    );
    const result = action(db);
    assert.equal(
      db.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok",
    );
    assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
    assert.equal(db.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get().busy, 0);
    return result;
  } finally {
    db.close();
  }
}

function seed(db, files) {
  const start = "2026-10-30T00:00:00Z",
    end = "2026-10-30T00:20:34Z";
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  for (const [path, content] of [
    [files.cover, Buffer.from(image, "base64")],
    [files.save, "slot-1: 游戏存档"],
    [files.backup, "backup slot 1"],
    [files.personal, '{"keep":true}'],
    [
      files.cache,
      '{"version":1,"response":{"success":true,"data":{"uniqueId":"TEST1234","name":"preserved"}}}',
    ],
  ]) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, { flag: "wx" });
  }
  const installation = dirname(dirname(files.save));
  db.exec("BEGIN IMMEDIATE");
  run(
    "INSERT INTO games(id,title,install_path,exe_path,save_path,cover_path,play_time_seconds,last_played_at,created_at,updated_at,status,favorite,notes,rating) VALUES (701,?,?,?,?,?,1234,?,?,?,'playing',1,'二周目',8.5)",
    title,
    installation,
    join(installation, "story.exe"),
    dirname(files.save),
    files.cover,
    end,
    start,
    end,
  );
  run("INSERT INTO tags(id,name,color) VALUES (702,'保留标签','#8080aa')");
  run("INSERT INTO game_tags(game_id,tag_id) VALUES (701,702)");
  run(
    "INSERT INTO play_sessions(id,game_id,started_at,ended_at,duration_seconds) VALUES(703,701,?,?,1234)",
    start,
    end,
  );
  run(
    "INSERT INTO scan_roots(id,path,enabled) VALUES(704,?,0)",
    dirname(installation),
  );
  for (const [k, v] of Object.entries({
    "opengal.library.sort": "time",
    "opengal.library.view": "list",
    "opengal.firstScan": "done",
    "opengal.touchgal.token": "synthetic-test-value",
    "opengal.game.701": JSON.stringify({
      source: "local",
      visitedAt: end,
      oldExtension: { keep: true },
    }),
  }))
    run("INSERT OR REPLACE INTO settings(key,value) VALUES (?,?)", k, v);
  db.exec("COMMIT");
}

function fingerprint(db) {
  const output = [];
  for (const table of [
    "games",
    "tags",
    "game_tags",
    "play_sessions",
    "scan_roots",
  ]) {
    const rows = db.prepare("SELECT * FROM " + table + " ORDER BY 1,2").all();
    assert.equal(rows.length, 1, "Missing or duplicated " + table + " fixture");
    output.push(rows);
  }
  const rows = db
    .prepare(
      "SELECT * FROM settings WHERE key IN ('opengal.library.sort','opengal.library.view','opengal.firstScan','opengal.touchgal.token','opengal.game.701') ORDER BY key",
    )
    .all();
  assert.equal(rows.length, 5, "Missing settings");
  return createHash("sha256")
    .update(JSON.stringify([...output, rows]))
    .digest("hex");
}

async function main() {
  const {
    GITHUB_ACTIONS,
    STARRYGAL_RUNNER_ENVIRONMENT,
    RUNNER_TEMP,
    RUNNER_ARCH,
    STARRYGAL_BINARY_SHA256,
    APPDATA,
    LOCALAPPDATA,
  } = process.env;
  assert(
    process.platform === "win32" &&
      GITHUB_ACTIONS === "true" &&
      RUNNER_ARCH === "X64" &&
      STARRYGAL_RUNNER_ENVIRONMENT === "github-hosted" &&
      RUNNER_TEMP &&
      APPDATA &&
      LOCALAPPDATA,
    "Refusing to touch anything outside an isolated GitHub-hosted Windows runner",
  );
  assert(
    !process.env.WEBVIEW2_USER_DATA_FOLDER &&
      !process.env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS,
    "Expected default WebView2 settings",
  );
  requireNormalUser();
  const [mode, application, work] = process.argv.slice(2);
  assert(["clean", "baseline", "upgrade", "retired"].includes(mode));
  const exe = resolve(application);
  assert.equal(basename(exe), "StarryGal.exe");
  assert.equal(dirname(dirname(exe)), resolve(RUNNER_TEMP));
  assert.equal(
    sha(exe),
    mode === "baseline"
      ? "56032592cd989026d34a894b90216d08d6b2e4790975021cd6d1933c15ec0906"
      : STARRYGAL_BINARY_SHA256.toLowerCase(),
  );
  const roaming = join(APPDATA, "top.loveyong.opengal"),
    local = join(LOCALAPPDATA, "top.loveyong.opengal");
  const database = () => openProfile(roaming, local);
  if (mode === "clean" || mode === "baseline") {
    assert(
      !existsSync(roaming) && !existsSync(local),
      "Refusing to use an existing data profile",
    );
    if (mode === "clean") {
      await launch(exe, "clean");
      withDb(database(), (db) =>
        assert.equal(db.prepare("SELECT count(*) AS n FROM games").get().n, 0),
      );
      console.log(
        "Clean profile: new white library, SQL migrations and database integrity passed.",
      );
      return;
    }
    await launch(exe, "initialize");
  }
  assert.equal(dirname(resolve(work)), resolve(RUNNER_TEMP));
  assert(/^StarryGal-fixture-[a-f0-9-]+$/i.test(basename(work)));
  const files = {
    cover: join(roaming, "covers", "fixture.png"),
    cache: join(roaming, "touchgal-cache", "v1", "detail", "fixture.json"),
    backup: join(local, "save-backups", "701", "fixture", "slot.sav"),
    personal: join(dirname(exe), "user-kept-settings.json"),
    save: join(work, "Games", "测试游戏", "Saves", "slot.sav"),
  };
  const fixture = join(work, "preservation.json");
  const fileHashes = () =>
    Object.fromEntries(Object.entries(files).map(([k, v]) => [k, sha(v)]));
  const snapshot = () => ({
    path: database(),
    data: withDb(database(), fingerprint),
    files: fileHashes(),
  });
  if (mode === "baseline") {
    withDb(database(), (db) => seed(db, files));
    const before = snapshot();
    await launch(exe, "baseline");
    assert.deepEqual(
      snapshot(),
      before,
      "Baseline did not retain seeded records",
    );
    writeFileSync(
      fixture,
      JSON.stringify({ ...before, dbHash: sha(database()) }),
      { flag: "wx" },
    );
  } else {
    const { dbHash, ...before } = JSON.parse(readFileSync(fixture, "utf8"));
    assert.equal(database(), before.path, "Database location changed");
    assert.equal(
      sha(database()),
      dbHash,
      "Installer changed the database before first launch",
    );
    assert.deepEqual(
      fileHashes(),
      before.files,
      "Installer changed preserved files",
    );
    await launch(exe, mode);
    assert.deepEqual(
      snapshot(),
      before,
      "Post-launch data did not match v0.5.0",
    );
    // A legitimate startup can checkpoint a WAL or add preferences. Compare
    // logical rows after launch; compare bytes again across the next installer.
    if (mode === "upgrade")
      writeFileSync(
        fixture,
        JSON.stringify({ ...before, dbHash: sha(database()) }),
      );
  }
  console.log(
    mode +
      ": game, favorite, notes, play time, tags, scan roots, settings, cover, cache, save, backup and personal file verified.",
  );
}

await main();
