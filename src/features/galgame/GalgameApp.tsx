import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowClockwiseIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  BooksIcon,
  CaretDownIcon,
  CheckCircleIcon,
  ClockCounterClockwiseIcon,
  DownloadSimpleIcon,
  HeartIcon,
  InfoIcon,
  MagnifyingGlassIcon,
  PaletteIcon,
  DotsThreeIcon,
  SlidersHorizontalIcon,
  SparkleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { BRAND } from "@/lib/brand";
import { type GameStatus } from "@/types/game";
import { useAppStore } from "@/store/app";
import { useGameLauncher } from "@/features/launch/useGameLauncher";
import { useGameProcessSync } from "@/features/launch/useGameProcess";
import LaunchDialog from "@/features/launch/LaunchDialog";
import { CloseBehaviorDialog } from "@/features/window/CloseBehaviorDialog";
import WindowControls from "@/features/window/WindowControls";
import { normalizeGameTitle } from "./title-matching";
import {
  addGame,
  desktop,
  folderFromPath,
  isGameExecutable,
  listGames,
  readPreference,
  clearPreviewCover,
  removeGame,
  resolveThemeMode,
  titleFromPath,
  updateGame,
  writePreference,
} from "./library";
import {
  CONTACT_URL,
  NOTICE_VERSION,
  REPOSITORY_URL,
  completionPatch,
  normalizedPath,
  normalizeLibraryDensity,
  noticeNeeded,
  visitPatch,
  type LibraryGame,
  type LibraryDensity,
} from "./model";
import {
  compareVersions,
  fetchLatestRelease,
  type LatestRelease,
} from "./update-check";
import {
  cancelDiscovery,
  discoverInstalledGames,
  launchSteamGame,
  listSteamRunningGames,
  type DiscoveredGame,
} from "./discovery";
import {
  lookupGameByName,
  registerMetadataProvider,
  type GameMetadata,
} from "./metadata";
import {
  createTouchGalClient,
  DEFAULT_TOUCHGAL_ENDPOINT,
  metadataPatch,
  validateEndpoint,
  validateToken,
} from "./touchgal";
import { touchgalTransport } from "./touchgal-transport";
import { TouchGalMatchDialog, TouchGalSourceDialog } from "./TouchGalDialogs";
import {
  AboutDialog,
  AddGameDialog,
  AppearanceDialog,
  Modal,
  NoticeDialog,
  ScanResultsDialog,
} from "./StudioDialogs";
import { PathRepairModal } from "./StarryFeaturesDialogs";
import {
  LiquidGlassProvider,
} from "./liquid-glass/LiquidGlassContext";
import { LiquidGlassLens } from "./liquid-glass/LiquidGlassLens";
import {
  LiquidGlassMenu,
  type GlassMenuItem,
} from "./liquid-glass/LiquidGlassMenu";
import { LiquidGlassSurface } from "./liquid-glass/LiquidGlassSurface";
import GamePage from "./GamePage";
import { moveGlassSelection, useReducedMotion } from "./studio-motion";
import { latestVisit } from "./studio-interactions";
import LibraryView, { LibraryCommands, type LibrarySort } from "./LibraryView";
import { useStudioAppearance } from "./useStudioAppearance";
import "./galgame.css";
import "./studio.css";
import "./liquid-glass.css";
import "./aurora.css";
import "./wallpaper.css";

type ModalKind =
  | "add"
  | "appearance"
  | "source"
  | "about"
  | "notice"
  | "scan"
  | "path-repair"
  | null;
type Filter = "all" | GameStatus;
type UpdateCheckStatus =
  "idle" | "checking" | "current" | "available" | "no-release" | "error";

function DesktopSync() {
  useGameProcessSync();
  return <CloseBehaviorDialog />;
}

function ExternalLink({
  href,
  label,
  children,
  className = "",
  glassHost = false,
  onClick,
}: {
  href: string;
  label: string;
  children: ReactNode;
  className?: string;
  glassHost?: boolean;
  onClick?: () => void;
}) {
  return (
    <a
      href={href}
      className={className}
      aria-label={label}
      title={label}
      target="_blank"
      rel="noreferrer"
      data-glass-host={glassHost ? "" : undefined}
      onClick={(event) => {
        onClick?.();
        if (!desktop) return;
        event.preventDefault();
        void import("@tauri-apps/plugin-opener")
          .then(({ openUrl }) => openUrl(href))
          .catch(() => {
            window.alert("未能打开浏览器，请访问：" + href);
          });
      }}
    >
      {children}
    </a>
  );
}

export default function GalgameApp() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [games, setGames] = useState<LibraryGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sort, setSort] = useState<LibrarySort>("added");
  const [density, setDensity] = useState<LibraryDensity>("compact");
  const searchInput = useRef<HTMLInputElement>(null);
  const libraryScroll = useRef<Record<string, number>>({});
  const lastLibraryPath = useRef("/library");
  const steamPending = useRef(new Set<number>());
  const [steamLaunching, setSteamLaunching] = useState<number[]>([]);
  const [steamRunning, setSteamRunning] = useState<number[]>([]);
  const [prefersDark, setPrefersDark] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : false,
  );
  const [libraryPreferencesReady, setLibraryPreferencesReady] = useState(false);
  const preferenceWrites = useRef(Promise.resolve());
  const main = useRef<HTMLElement>(null);
  const [modal, setModal] = useState<ModalKind>(null);
  const [noticeReady, setNoticeReady] = useState(false);
  const [latestRelease, setLatestRelease] = useState<LatestRelease | null>(
    null,
  );
  const [updateCheckStatus, setUpdateCheckStatus] =
    useState<UpdateCheckStatus>("idle");
  const { appearance, adjustAppearance, background, wallpaperUrl, wallpaper } =
    useStudioAppearance();
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanKind, setScanKind] = useState<"automatic" | "folder">("automatic");
  const [scanPath, setScanPath] = useState("");
  const [candidates, setCandidates] = useState<DiscoveredGame[]>([]);
  const [removeId, setRemoveId] = useState<number | null>(null);
  const [loadError, setLoadError] = useState("");
  const [sourceUrl, setSourceUrl] = useState(DEFAULT_TOUCHGAL_ENDPOINT);
  const [allowNsfw, setAllowNsfw] = useState(false);
  const [sourceToken, setSourceToken] = useState("");
  const [sourceReady, setSourceReady] = useState(false);
  const metadataClient = useMemo(
    () =>
      createTouchGalClient(
        sourceUrl,
        allowNsfw,
        touchgalTransport,
        sourceToken,
      ),
    [sourceUrl, allowNsfw, sourceToken],
  );
  const [metadataBusy, setMetadataBusy] = useState(false);
  const [metadataMessage, setMetadataMessage] = useState("");
  const [metadataBatch, setMetadataBatch] = useState(false);
  const [metadataTask, setMetadataTask] = useState("");
  const [metadataTaskError, setMetadataTaskError] = useState(false);
  const metadataBatchController = useRef<AbortController | null>(null);
  const folderPicker = useRef<HTMLInputElement>(null);
  const firstScanStarted = useRef(false);
  const metadataKeys = useRef(new Set<string>());
  const updateCheckRequest = useRef<Promise<LatestRelease | null> | null>(null);
  const updateCheckController = useRef<AbortController | null>(null);
  const revision = useAppStore((state) => state.playTimeRevision);
  const launcher = useGameLauncher(() => {
    void refresh();
  });
  const match = /^\/library\/([1-9]\d*)$/.exec(pathname);
  const detailId = match ? Number(match[1]) : null;
  const game = games.find((item) => item.id === detailId) || null;
  const libraryPath = detailId === null ? pathname : lastLibraryPath.current;
  const route =
    libraryPath === "/favorites"
      ? "favorites"
      : libraryPath === "/recent"
        ? "recent"
        : libraryPath === "/completed"
          ? "completed"
          : "library";

  async function refresh() {
    try {
      setGames(await listGames());
      setLoadError("");
    } catch {
      setLoadError("游戏库暂时无法读取，请重试。");
    } finally {
      setLoading(false);
    }
  }
  function saveLibraryPreference(
    key: "sort" | "view" | "density",
    value: string,
  ) {
    // Serialize writes so rapid changes cannot finish in the wrong order.
    preferenceWrites.current = preferenceWrites.current
      .then(() => writePreference("library." + key, value))
      .catch(() => setToast("游戏库显示设置未能保存，请重试。"));
  }
  function replaceGame(updated: LibraryGame) {
    setGames((current) =>
      current.map((item) => (item.id === updated.id ? updated : item)),
    );
  }
  async function checkForUpdates(manual = true) {
    setUpdateCheckStatus("checking");
    let request = updateCheckRequest.current;
    if (!request) {
      const controller = new AbortController();
      updateCheckController.current = controller;
      request = fetchLatestRelease(controller.signal);
      updateCheckRequest.current = request;
    }
    try {
      const release = await request;
      if (updateCheckController.current?.signal.aborted) return;
      if (!release) {
        setLatestRelease(null);
        setUpdateCheckStatus("no-release");
        if (manual) setToast("GitHub 还没有正式发布版本，应用会定期自动检查。");
        return;
      }
      if (compareVersions(release.version, BRAND.version) > 0) {
        setLatestRelease(release);
        setUpdateCheckStatus("available");
        setToast(`发现新版本 v${release.version}，可从发布页查看。`);
      } else {
        setLatestRelease(null);
        setUpdateCheckStatus("current");
        if (manual) setToast(`当前已是最新版本 v${BRAND.version}。`);
      }
    } catch {
      if (updateCheckController.current?.signal.aborted) return;
      setUpdateCheckStatus("error");
      if (manual) setToast("检查更新失败，请检查网络后重试。");
    } finally {
      if (updateCheckRequest.current === request)
        updateCheckRequest.current = null;
    }
  }

  useEffect(() => {
    void refresh();
  }, [revision]);
  useEffect(() => {
    let active = true;
    void Promise.all([
      readPreference("library.sort"),
      readPreference("library.view"),
      readPreference("library.density"),
    ])
      .then(([savedSort, savedView, savedDensity]) => {
        if (!active) return;
        if (["added", "recent", "name", "time"].includes(savedSort || ""))
          setSort(savedSort as LibrarySort);
        if (savedView === "grid" || savedView === "list") setView(savedView);
        setDensity(normalizeLibraryDensity(savedDensity));
        if (savedDensity === "comfortable")
          saveLibraryPreference("density", "compact");
      })
      .catch(() => {
        if (active) setToast("游戏库显示设置暂时无法读取。");
      })
      .finally(() => {
        if (active) setLibraryPreferencesReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  useLayoutEffect(() => {
    main.current?.scrollTo({
      top: detailId === null ? libraryScroll.current[route] || 0 : 0,
      left: 0,
      behavior: "instant",
    });
  }, [pathname, loading]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        (event.key.toLowerCase() === "k" || event.key.toLowerCase() === "f")
      ) {
        if (
          document.querySelector(
            'dialog[open], [role="dialog"][aria-modal="true"], [role="alertdialog"]',
          )
        )
          return;
        event.preventDefault();
        if (detailId !== null) navigate(lastLibraryPath.current);
        searchInput.current?.focus();
        searchInput.current?.select();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [detailId, navigate]);
  useEffect(() => {
    const timer = window.setTimeout(() => void checkForUpdates(false), 1800);
    const interval = window.setInterval(
      () => void checkForUpdates(false),
      6 * 60 * 60 * 1000,
    );
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
      updateCheckController.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (pathname === "/" || pathname === "/home")
      navigate("/library", { replace: true });
  }, [pathname, navigate]);
  useEffect(() => {
    setQuery("");
    setFilter("all");
  }, [route]);
  useLayoutEffect(() => {
    if (detailId === null)
      main.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [query, filter]);
  useEffect(() => {
    document.documentElement.className = "galgame-theme";
    document.title = BRAND.title;
    let active = true;
    void readPreference("noticeSeen")
      .then((seen) => {
        if (!active) return;
        if (noticeNeeded(seen)) setModal("notice");
        else setNoticeReady(true);
      })
      .catch(() => {
        if (active) setModal("notice");
      });
    void Promise.all([
      readPreference("touchgal.endpoint"),
      readPreference("touchgal.allowNsfw"),
      readPreference("touchgal.token"),
    ])
      .then(([url, allow, token]) => {
        if (!active) return;
        try {
          setSourceUrl(validateEndpoint(url || DEFAULT_TOUCHGAL_ENDPOINT));
        } catch {
          setSourceUrl(DEFAULT_TOUCHGAL_ENDPOINT);
        }
        try {
          setSourceToken(validateToken(token || ""));
        } catch {
          setSourceToken("");
        }
        setAllowNsfw(allow === "true");
        setSourceReady(true);
      })
      .catch(() => {
        if (active) setSourceReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4600);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (launcher.error || launcher.notice)
      setToast(launcher.error || launcher.notice || "");
  }, [launcher.error, launcher.notice]);
  useEffect(() => {
    if (!desktop) return;
    let active = true;
    let stop: (() => void) | undefined;
    void listSteamRunningGames()
      .then((ids) => {
        if (active) setSteamRunning(ids);
      })
      .catch(() => {});
    void import("@tauri-apps/api/event")
      .then(({ listen }) =>
        listen<number[]>("steam-running-changed", (event) => {
          if (active && Array.isArray(event.payload)) {
            setSteamRunning(event.payload);
          }
        }),
      )
      .then((unlisten) => {
        if (active) stop = unlisten;
        else unlisten();
      })
      .catch(() => {});
    return () => {
      active = false;
      stop?.();
    };
  }, []);
  useEffect(() => {
    if (!desktop) return;
    let active = true;
    let stop: (() => void) | undefined;
    void import("@tauri-apps/api/event")
      .then(({ listen }) =>
        listen<string>("game-discovery-progress", (event) => {
          if (active) setScanPath(event.payload);
        }),
      )
      .then((unlisten) => {
        if (active) stop = unlisten;
        else unlisten();
      });
    return () => {
      active = false;
      stop?.();
    };
  }, []);
  useEffect(() => {
    if (!desktop || !noticeReady || firstScanStarted.current) return;
    firstScanStarted.current = true;
    void readPreference("firstScan")
      .then((value) => {
        if (value !== "done") void automaticScan(true);
      })
      .catch(() => setToast("首次扫描设置未能读取，可点击“自动查找”重试。"));
  }, [noticeReady]);
  useEffect(() => {
    registerMetadataProvider(sourceReady ? metadataClient.provider : null);
    metadataKeys.current.clear();
    metadataBatchController.current?.abort();
    return () => {
      registerMetadataProvider(null);
      metadataBatchController.current?.abort();
    };
  }, [metadataClient, sourceReady]);
  useEffect(() => {
    setMetadataMessage("");
    if (!game || !sourceReady || game.touchgalId) return;
    const target = game;
    const key = target.id + "|" + target.title;
    if (metadataKeys.current.has(key)) return;
    metadataKeys.current.add(key);
    const controller = new AbortController();
    let completed = false;
    setMetadataBusy(true);
    void lookupGameByName(target.title, controller.signal)
      .then(async (result) => {
        if (controller.signal.aborted) return;
        if (!result) {
          setMetadataMessage("未能自动确认条目，请点击“匹配资料”搜索并选择。");
          completed = true;
          return;
        }
        const current = (await listGames()).find(
          (item) => item.id === target.id,
        );
        if (
          controller.signal.aborted ||
          !current ||
          current.title !== target.title
        )
          return;
        const updated = await updateGame(
          current.id,
          metadataPatch(current, result),
        );
        completed = true;
        metadataKeys.current.add(updated.id + "|" + updated.title);
        if (!controller.signal.aborted) replaceGame(updated);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          metadataKeys.current.delete(key);
          setMetadataMessage(
            cause instanceof Error ? cause.message : String(cause),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setMetadataBusy(false);
      });
    return () => {
      if (!completed) metadataKeys.current.delete(key);
      controller.abort();
      setMetadataBusy(false);
    };
  }, [game?.id, game?.title, metadataClient, sourceReady]);

  async function applyMetadata(
    id: number,
    title: string,
    result: GameMetadata,
    replace = false,
  ) {
    const current = (await listGames()).find((item) => item.id === id);
    if (!current || current.title !== title)
      throw new Error("游戏名称已改变，请重新打开匹配窗口。");
    replaceGame(await updateGame(id, metadataPatch(current, result, replace)));
    setMetadataMessage("资料已保存。");
  }
  async function completeLibraryMetadata(newGames?: LibraryGame[]) {
    if (metadataBatch) {
      if (!newGames) metadataBatchController.current?.abort();
      return;
    }
    const controller = new AbortController();
    metadataBatchController.current = controller;
    setMetadataBatch(true);
    setMetadataTask("正在准备资料补全…");
    setMetadataTaskError(false);
    let matched = 0;
    let checked = 0;
    try {
      const pending = (newGames ?? (await listGames())).filter(
        (item) => !item.touchgalId,
      );
      if (!pending.length) {
        setMetadataTask(
          "所有作品已有匹配资料。需要刷新时，可在作品详情中更新。",
        );
        return;
      }
      for (const item of pending) {
        if (controller.signal.aborted) break;
        setMetadataTask(
          `正在补全 ${checked + 1}/${pending.length} · ${item.title}`,
        );
        if ([...item.title.trim()].length < 3) {
          checked++;
          continue;
        }
        const result = await metadataClient.provider.searchByName(
          item.title,
          controller.signal,
        );
        if (controller.signal.aborted) break;
        if (result) {
          await applyMetadata(item.id, item.title, result);
          matched++;
        }
        checked++;
        setMetadataTask(
          `正在补全资料 ${checked}/${pending.length} · 已匹配 ${matched} 部`,
        );
      }
      setMetadataTask(
        `${controller.signal.aborted ? "已停止补全" : "资料补全结束"}，已匹配 ${matched} 部；未匹配作品可进入详情手动选择。`,
      );
    } catch (cause) {
      if (controller.signal.aborted)
        setMetadataTask(`已停止补全，已保存 ${matched} 部。`);
      else {
        setMetadataTaskError(true);
        setMetadataTask(
          (cause instanceof Error ? cause.message : String(cause)) +
            ` 已保存 ${matched} 部。`,
        );
      }
    } finally {
      setMetadataBatch(false);
      if (metadataBatchController.current === controller)
        metadataBatchController.current = null;
    }
  }

  async function acknowledgeNotice() {
    try {
      await writePreference("noticeSeen", NOTICE_VERSION);
    } catch {
      setToast("本次已读公告；本地存储暂不可用，下次启动可能再次显示。");
    }
    setModal(null);
    setNoticeReady(true);
  }
  async function openGame(item: LibraryGame) {
    if (detailId === null) lastLibraryPath.current = pathname;
    try {
      const updated = await updateGame(
        item.id,
        visitPatch(item, new Date().toISOString()),
      );
      replaceGame(updated);
      navigate("/library/" + item.id);
    } catch {
      setToast("未能打开这部游戏，请重试。");
    }
  }
  async function toggleFavorite(item: LibraryGame) {
    try {
      replaceGame(
        await updateGame(item.id, { favorite: item.favorite ? 0 : 1 }),
      );
    } catch {
      setToast("收藏未能保存，请重试。");
    }
  }
  async function setComplete(item: LibraryGame, complete: boolean) {
    try {
      replaceGame(await updateGame(item.id, completionPatch(item, complete)));
      setToast(complete ? "这段旅程，已经好好收藏。" : "已取消通关标记。");
    } catch {
      setToast("通关状态未能保存。");
    }
  }
  async function startGame(item: LibraryGame) {
    if (!desktop) {
      setToast("网页预览不能运行本地程序，请在桌面版中开始游戏。");
      return;
    }
    if (item.source === "steam" && item.steamAppId) {
      if (steamPending.current.has(item.id)) return;
      steamPending.current.add(item.id);
      setSteamLaunching([...steamPending.current]);
      try {
        await launchSteamGame(item.steamAppId, item.id);
        setToast("已向 Steam 发送启动请求，将自动跟踪游玩时长。");
      } catch (cause) {
        setToast(cause instanceof Error ? cause.message : String(cause));
      } finally {
        steamPending.current.delete(item.id);
        setSteamLaunching([...steamPending.current]);
      }
    } else await launcher.launch(item);
  }

  async function importCandidates(items: DiscoveredGame[]) {
    let imported = 0;
    const importedGames: LibraryGame[] = [];
    const failed: DiscoveredGame[] = [];
    for (const item of items) {
      try {
        const added = await addGame({
          title: item.title.trim(),
          installPath: item.installPath,
          exePath: item.exePath,
          source: item.source,
          steamAppId: item.steamAppId,
        });
        importedGames.push(added);
        imported++;
      } catch {
        const current = await listGames();
        if (
          !current.some(
            (game) =>
              normalizedPath(game.installPath) ===
              normalizedPath(item.installPath),
          )
        )
          failed.push(item);
      }
    }
    await refresh();
    if (sourceReady && importedGames.length && !metadataBatch)
      void completeLibraryMetadata(importedGames);
    if (failed.length) {
      setCandidates(failed);
      setModal("scan");
      throw new Error(
        "部分游戏未能导入，请检查名称与目录后重试。已成功导入 " +
          imported +
          " 部。",
      );
    }
    setModal(null);
    setToast(
      imported
        ? "已收录 " + imported + " 部本地游戏。"
        : "这些游戏已经在你的收藏中了。",
    );
  }

  async function automaticScan(first = false) {
    if (!desktop) {
      setToast("自动查找本地目录和 Steam 游戏，需要运行桌面版。");
      return;
    }
    if (busy) return;
    setBusy(true);
    setScanKind("automatic");
    setScanPath("");
    try {
      const report = await discoverInstalledGames();
      if (report.cancelled) {
        setToast("扫描已取消，已有游戏记录保留。");
        return;
      }
      if (first) await writePreference("firstScan", "done");
      if (report.games.length) {
        setCandidates(report.games);
        setModal("scan");
      }
      setToast(
        report.games.length
          ? "发现 " + report.games.length + " 部候选游戏，确认后加入游戏库。"
          : "没有发现新的游戏，可指定文件夹继续扫描。",
      );
      if (report.warnings.length) setToast(report.warnings.join(" "));
    } catch (cause) {
      setToast(
        "扫描未完成：" +
          (cause instanceof Error ? cause.message : String(cause)),
      );
    } finally {
      setBusy(false);
      setScanPath("");
    }
  }

  async function importFolder() {
    if (!desktop) {
      folderPicker.current?.click();
      return;
    }
    if (busy) return;
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const path = await open({
        directory: true,
        multiple: false,
        title: "选择游戏目录",
      });
      if (typeof path !== "string") return;
      setBusy(true);
      setScanKind("folder");
      setScanPath(path);
      const { scanDirectory } = await import("@/features/scan/types");
      const result = await scanDirectory(path, 8);
      const items: DiscoveredGame[] = result
        .filter((item) => !item.alreadyImported && item.suggestedExe)
        .map((item) => ({
          title: item.suggestedTitle || item.folderName,
          installPath: item.folderPath,
          exePath: item.suggestedExe,
          source: "local",
          steamAppId: null,
          recognized: true,
        }));
      if (items.length) {
        setCandidates(items);
        setModal("scan");
      } else setToast("这个目录没有可添加的新游戏。");
    } catch {
      setToast("扫描未完成，请检查目录是否可访问。");
    } finally {
      setBusy(false);
    }
  }

  async function browserFolder(files: FileList | null) {
    if (!files) return;
    const seen = new Set(games.map((item) => normalizedPath(item.installPath)));
    const items: DiscoveredGame[] = [];
    for (const file of Array.from(files)) {
      if (!isGameExecutable(file.name)) continue;
      const path = file.webkitRelativePath || file.name;
      const folder = folderFromPath(path);
      const key = normalizedPath(folder);
      if (seen.has(key)) continue;
      seen.add(key);
      const base = titleFromPath(file.name);
      items.push({
        title: /^(game|start|play)$/i.test(base)
          ? folder.split(/[\\/]/).pop() || base
          : base,
        installPath: folder,
        exePath: path,
        source: "local",
        steamAppId: null,
        recognized: true,
      });
    }
    if (items.length) {
      setCandidates(items);
      setModal("scan");
    } else setToast("没有找到新的游戏主程序。");
    if (folderPicker.current) folderPicker.current.value = "";
  }

  // Keep the shelves and the recent tiles on the same clock, including
  // timestamps from Steam with a different UTC offset. Once per library edit,
  // not once per animation, search keypress or glass slider step.
  const { shelves, visits } = useMemo(() => {
    const visits = new Map(games.map((game) => [game.id, latestVisit(game)]));
    return {
      visits,
      shelves: {
        library: games,
        favorites: games.filter((game) => game.favorite),
        recent: games.filter((game) => visits.get(game.id)),
        completed: games.filter((game) => game.status === "completed"),
      },
    };
  }, [games]);
  const routeGames = shelves[route];
  const normalizedQuery = normalizeGameTitle(query);
  const displayed = useMemo(() => routeGames
    .filter(
      (item) =>
        (filter === "all" || item.status === filter) &&
        (!normalizedQuery ||
          [
            item.title,
            item.originalTitle || "",
            item.sourceTitle || "",
            item.developer || "",
            ...item.tags,
          ].some((name) => normalizeGameTitle(name).includes(normalizedQuery))),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.title.localeCompare(b.title, "zh-CN")
        : sort === "time"
          ? b.playTimeSeconds - a.playTimeSeconds
          : sort === "recent"
            ? (visits.get(b.id) ?? 0) - (visits.get(a.id) ?? 0)
            : b.createdAt.localeCompare(a.createdAt),
    ), [routeGames, filter, normalizedQuery, sort, visits]);
  const iconProps = { size: 20, weight: "regular" as const };
  const resolvedTheme = resolveThemeMode(appearance.themeMode, prefersDark);
  const systemStill = useReducedMotion();
  const effectiveAppearance = useMemo(() =>
    systemStill && !appearance.reduceMotion ? { ...appearance, reduceMotion: true } : appearance,
    [appearance, systemStill],
  );
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setPrefersDark(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.dataset.palette = appearance.palette;
    root.style.setProperty("--gg-alpha", String(appearance.opacity / 100));
    root.style.setProperty("--gg-blur", appearance.blur + "px");
  }, [resolvedTheme, appearance.palette, appearance.opacity, appearance.blur]);
  const style = {
    "--gg-alpha": appearance.opacity / 100,
    "--gg-blur": appearance.blur + "px",
    "--gg-wallpaper-opacity": appearance.wallpaperOpacity / 100,
    "--gg-content-alpha": appearance.contentOpacity / 100,
    "--gg-wallpaper": wallpaperUrl ? `url("${wallpaperUrl}")` : "none",
  } as CSSProperties;

  const utilityMenuItems: GlassMenuItem[] = [
    {
      kind: "action",
      id: "notice",
      label: "公告",
      onSelect: () => setModal("notice"),
    },
    ...(desktop
      ? [
          {
            kind: "action" as const,
            id: "path-repair",
            label: "路径检查与修复",
            onSelect: () => setModal("path-repair"),
          },
        ]
      : []),
    {
      kind: "action",
      id: "check-updates",
      label: updateCheckStatus === "checking" ? "正在检查更新…" : "检查更新",
      disabled: updateCheckStatus === "checking",
      onSelect: () => void checkForUpdates(),
    },
    ...(latestRelease && updateCheckStatus === "available"
      ? [
          {
            kind: "link" as const,
            id: "latest-release",
            label: `发现新版本 v${latestRelease.version}`,
            href: latestRelease.url,
            externalLabel: `查看新版本 v${latestRelease.version}`,
          },
        ]
      : []),
    ...(updateCheckStatus === "current"
      ? [{ kind: "status" as const, id: "update-current", label: "当前已是最新版本" }]
      : updateCheckStatus === "error"
        ? [{ kind: "status" as const, id: "update-error", label: "检查失败，可重试" }]
        : updateCheckStatus === "no-release"
          ? [{ kind: "status" as const, id: "update-none", label: "暂无正式发布版本" }]
          : []),
    {
      kind: "link",
      id: "contact",
      label: "反馈与联系",
      href: CONTACT_URL,
      externalLabel: "反馈与联系",
    },
    {
      kind: "link",
      id: "repository",
      label: "GitHub 源码",
      href: REPOSITORY_URL,
      externalLabel: "查看 GitHub 源码",
    },
  ];

  return (
    <LiquidGlassProvider appearance={effectiveAppearance} theme={resolvedTheme} wallpaperUrl={wallpaperUrl}>
    <div
      className="gg-app"
      data-theme={resolvedTheme}
      data-background={background}
      data-palette={appearance.palette}
      data-reduce-motion={effectiveAppearance.reduceMotion}
      style={style}
    >
      <div className="gg-wallpaper" aria-hidden="true" />
      <div className="gg-wallpaper-scrim" aria-hidden="true" />
      {appearance.particles && !effectiveAppearance.reduceMotion && (
        <div className="gg-particles" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <SparkleIcon
              key={i}
              weight="fill"
              style={{
                left: ((i * 13 + 7) % 100) + "%",
                top: ((i * 23 + 9) % 100) + "%",
                animationDelay: -i * 2.3 + "s",
                animationDuration: 16 + i * 2 + "s",
              }}
            />
          ))}
        </div>
      )}
      {desktop && <DesktopSync />}
      <aside className="gg-sidebar gg-glass" data-glass-host="">
        <LiquidGlassSurface
          variant="sidebar"
          optics={
            background === "white" && resolvedTheme === "light"
              ? {
                  outlineAlpha: 0.045,
                  refraction: 0.35,
                  rim: 0.51,
                  reflection: 0.16,
                  shadow: 0.15,
                }
              : undefined
          }
        />
        <NavLink
          to="/library"
          className="gg-brand"
          title={BRAND.name + " 游戏库"}
          aria-label={BRAND.name + " 游戏库"}
        >
          <span className="gg-brand-icon">
            <img src={BRAND.icon} alt="" width={46} height={46} />
          </span>
          <span>
            <strong>{BRAND.name}</strong>
            <small>你的故事收藏馆</small>
          </span>
        </NavLink>
        <div className="gg-nav-caption">我的收藏</div>
        <nav className="gg-navigation" aria-label="主导航" onKeyDown={moveGlassSelection} data-glass-host="">
          <LiquidGlassLens value={route} />
          <NavLink
            to="/library"
            end
            title="游戏库"
            aria-label="游戏库"
            data-glass-option=""
            className={route === "library" ? "active" : ""}
          >
            {route === "library" && (
              <span className="gg-lens-highlight" data-glass-highlight="" aria-hidden="true" />
            )}
            <span className="gg-lens-label">
              <BooksIcon {...iconProps} />
              <span>全部游戏</span>
              <small>{games.length}</small>
            </span>
          </NavLink>
          <NavLink
            to="/favorites"
            title="心动收藏"
            aria-label="心动收藏"
            data-glass-option=""
            className={route === "favorites" ? "active" : ""}
          >
            {route === "favorites" && (
              <span className="gg-lens-highlight" data-glass-highlight="" aria-hidden="true" />
            )}
            <span className="gg-lens-label">
              <HeartIcon {...iconProps} />
              <span>心动收藏</span>
              <small>{shelves.favorites.length}</small>
            </span>
          </NavLink>
          <NavLink
            to="/recent"
            title="最近游玩"
            aria-label="最近游玩"
            data-glass-option=""
            className={route === "recent" ? "active" : ""}
          >
            {route === "recent" && (
              <span className="gg-lens-highlight" data-glass-highlight="" aria-hidden="true" />
            )}
            <span className="gg-lens-label">
              <ClockCounterClockwiseIcon {...iconProps} />
              <span>最近游玩</span>
              <small>{shelves.recent.length}</small>
            </span>
          </NavLink>
          <NavLink
            to="/completed"
            title="已通关"
            aria-label="已通关"
            data-glass-option=""
            className={route === "completed" ? "active" : ""}
          >
            {route === "completed" && (
              <span className="gg-lens-highlight" data-glass-highlight="" aria-hidden="true" />
            )}
            <span className="gg-lens-label">
              <CheckCircleIcon {...iconProps} />
              <span>已通关</span>
              <small>{shelves.completed.length}</small>
            </span>
          </NavLink>
        </nav>
        <div className="gg-sidebar-spacer" />
        <details className="gg-sidebar-resources">
          <summary aria-label="探索与资源" title="探索与资源">
            <DownloadSimpleIcon size={18} />
            <span>探索与资源</span>
            <CaretDownIcon size={13} />
          </summary>
          <div className="gg-resource-shortcuts">
            <ExternalLink href="https://www.touchgal.ink/" label="TouchGal下载">
              <span>TouchGal</span>
              <ArrowUpRightIcon size={14} />
            </ExternalLink>
            <ExternalLink href="https://inarigal.com/" label="InariGAL下载">
              <span>InariGAL</span>
              <ArrowUpRightIcon size={14} />
            </ExternalLink>
            <ExternalLink
              href="https://www.moyu.moe/"
              label="补丁下载 · Moyu Moe"
            >
              <span>补丁下载</span>
              <ArrowUpRightIcon size={14} />
            </ExternalLink>
          </div>
        </details>
        <div className="gg-sidebar-settings">
          <button aria-label="外观与玻璃" title="外观与玻璃" onClick={() => setModal("appearance")}>
            <PaletteIcon size={19} />
            <span>外观与玻璃</span>
          </button>
          <button aria-label="资料设置" title="资料设置" onClick={() => setModal("source")}>
            <SlidersHorizontalIcon size={19} />
            <span>资料设置</span>
          </button>
          <LiquidGlassMenu
            className="gg-sidebar-utility-menu"
            triggerClassName="gg-utility-toggle"
            triggerContent={
              <>
                <DotsThreeIcon size={20} />
                <span>更多</span>
              </>
            }
            menuAriaLabel="更多操作"
            triggerAriaLabel="更多"
            align="left"
            preferredSide="top"
            minWidth={196}
            items={utilityMenuItems}
          />
        </div>
        <div className="gg-sidebar-foot">
          <button
            className="gg-about-button"
            aria-label="关于项目"
            title="关于项目"
            onClick={() => setModal("about")}
          >
            <InfoIcon size={18} />
          </button>
        </div>
      </aside>

      <div className="gg-workspace">
        <header className="gg-topbar" data-tauri-drag-region data-glass-host="">
          <LiquidGlassSurface variant="topbar" />
          <div className="gg-command-search" role="search" data-glass-host="">
            <LiquidGlassSurface
              variant="input"
              droplet={query ? "apart" : "merged"}
            />
            <label htmlFor="gg-library-search" aria-label="搜索游戏"><MagnifyingGlassIcon size={18} /></label>
            <input
              id="gg-library-search"
              ref={searchInput}
              aria-label="搜索游戏"
              placeholder="搜索游戏、会社或标签"
              aria-keyshortcuts="Control+k Meta+k"
              value={query}
              onChange={(event) => {
                if (detailId !== null) navigate(lastLibraryPath.current);
                setQuery(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setQuery("");
                  event.currentTarget.blur();
                }
              }}
            />
            {!query && <kbd>Ctrl K</kbd>}
            <button
              type="button"
              className="gg-search-clear"
              data-glass-drop=""
              aria-label="清空搜索"
              aria-hidden={!query}
              tabIndex={query ? 0 : -1}
              onClick={() => {
                setQuery("");
                searchInput.current?.focus();
              }}
            >
              <XIcon size={14} />
            </button>
          </div>
          <div className="gg-title-drag" data-tauri-drag-region />
          <div className="gg-topbar-actions">
            {detailId === null && (
              <LibraryCommands
                add={() => setModal("add")}
                scan={() => void automaticScan()}
                scanFolder={() => void importFolder()}
                busy={busy}
              />
            )}
            {latestRelease && updateCheckStatus === "available" && (
              <ExternalLink
                className="gg-update-badge"
                href={latestRelease.url}
                label={`查看新版本 v${latestRelease.version}`}
                glassHost
              >
                <LiquidGlassSurface variant="button" material="tinted" pull={false} />
                发现更新
                <ArrowUpRightIcon size={14} />
              </ExternalLink>
            )}
            {desktop && <WindowControls onError={setToast} />}
          </div>
        </header>
        <main
          ref={main}
          aria-label={detailId === null ? "浏览游戏库" : "游戏详情"}
          tabIndex={-1}
          onScroll={(event) => {
            const pane = event.currentTarget;
            pane.parentElement?.toggleAttribute("data-scrolled", pane.scrollTop > 8);
            pane.parentElement?.toggleAttribute("data-deep", pane.scrollTop > pane.clientHeight * 0.8);
            if (detailId === null)
              libraryScroll.current[route] = event.currentTarget.scrollTop;
          }}
          className={"gg-main" + (detailId === null ? " gg-library-page" : "")}
        >
          {busy && (
            <div className="gg-scan-progress gg-glass" role="status" data-glass-host="">
              <LiquidGlassSurface variant="toast" />
              <ArrowClockwiseIcon size={18} />
              <span>
                {scanKind === "automatic"
                  ? "正在发现本地故事"
                  : "正在扫描游戏文件夹"}
                <small title={scanPath}>
                  {scanPath || "正在读取游戏目录…"}
                </small>
              </span>
              {desktop && scanKind === "automatic" && (
                <button
                  className="gg-text-button"
                  onClick={() =>
                    void cancelDiscovery().catch(() =>
                      setToast("取消扫描未能完成，请重试。"),
                    )
                  }
                >
                  取消扫描
                </button>
              )}
            </div>
          )}
          {metadataTask && detailId === null && (
            <div
              className={`gg-task-banner gg-glass ${metadataTaskError ? "is-error" : ""}`}
              role={metadataTaskError ? "alert" : "status"}
              data-glass-host=""
            >
              <LiquidGlassSurface variant="toast" />
              {metadataBatch ? (
                <ArrowClockwiseIcon size={18} className="gg-spin" />
              ) : metadataTaskError ? (
                <InfoIcon size={18} />
              ) : (
                <CheckCircleIcon size={18} />
              )}
              <span>{metadataTask}</span>
              {metadataTaskError && !metadataBatch && (
                <button
                  className="gg-text-button"
                  onClick={() => void completeLibraryMetadata()}
                >
                  重试
                </button>
              )}
              <button
                className="gg-text-button"
                onClick={() =>
                  metadataBatch
                    ? metadataBatchController.current?.abort()
                    : setMetadataTask("")
                }
              >
                {metadataBatch ? "停止补全" : "收起"}
              </button>
            </div>
          )}
          {detailId !== null ? (
            game ? (
              <GamePage
                key={game.id}
                game={game}
                back={() => navigate(lastLibraryPath.current)}
                favorite={() => void toggleFavorite(game)}
                complete={(value) => void setComplete(game, value)}
                rename={async (title) => {
                  replaceGame(
                    await updateGame(game.id, {
                      title,
                      touchgalId: null,
                      touchgalUrl: null,
                      sourceTitle: null,
                      communityRating: null,
                      communityRatingCount: 0,
                    }),
                  );
                }}
                saveCover={async (customCoverPath) => {
                  replaceGame(await updateGame(game.id, { customCoverPath }));
                  if (!desktop && customCoverPath === null)
                    await clearPreviewCover(game.id).catch(() => {});
                }}
                launch={() => void startGame(game)}
                launchPending={steamLaunching.includes(game.id)}
                steamRunning={steamRunning.includes(game.id)}
                remove={() => setRemoveId(game.id)}
                metadataBusy={metadataBusy}
                metadataMessage={metadataMessage}
                metadataClient={metadataClient}
                applyMetadata={(result, replace) =>
                  applyMetadata(game.id, game.title, result, replace)
                }
                saveVideo={async (videoUrl) => {
                  replaceGame(
                    await updateGame(game.id, {
                      videoUrl,
                      videoOverride: true,
                    }),
                  );
                }}
                saveLaunch={async (exePath, launchArgs) => {
                  if (desktop) {
                    const { invoke } = await import("@tauri-apps/api/core");
                    await invoke("game_executable_validate", { exePath });
                  }
                  replaceGame(
                    await updateGame(game.id, {
                      exePath,
                      launchArgs,
                      source: "local",
                    }),
                  );
                  setToast("启动与辅助设置已保存。");
                }}
                saveSavePath={async (savePath) => {
                  replaceGame(await updateGame(game.id, { savePath }));
                }}
                restoreSteam={async () => {
                  replaceGame(await updateGame(game.id, { source: "steam" }));
                }}
              />
            ) : (
              <div className="gg-empty gg-glass" data-glass-host="">
                <LiquidGlassSurface variant="card" />
                <BooksIcon size={42} weight="light" />
                <h3>
                  {loading ? "正在打开这段故事…" : "这段故事暂时不在游戏库中"}
                </h3>
                <button
                  className="gg-button gg-secondary"
                  data-glass-host=""
                  onClick={() => navigate("/library")}
                >
                  <LiquidGlassSurface variant="button" material="clear" pull={false} />
                  返回游戏库
                  <ArrowRightIcon size={16} />
                </button>
              </div>
            )
          ) : (
            <LibraryView
              games={games}
              routeGames={routeGames}
              displayed={displayed}
              route={route}
              query={query}
              filter={filter}
              view={view}
              sort={sort}
              density={density}
              ready={libraryPreferencesReady}
              loading={loading}
              error={loadError}
              busy={busy}
              sourceReady={sourceReady}
              metadataBatch={metadataBatch}
              steamLaunching={steamLaunching}
              steamRunning={steamRunning}
              setFilter={setFilter}
              setView={(value) => {
                setView(value);
                saveLibraryPreference("view", value);
              }}
              setSort={(value) => {
                setSort(value);
                saveLibraryPreference("sort", value);
              }}
              setDensity={(value) => {
                setDensity(value);
                saveLibraryPreference("density", value);
              }}
              clearSearch={() => setQuery("")}
              openGame={(item) => void openGame(item)}
              launch={(item) => void startGame(item)}
              favorite={(item) => void toggleFavorite(item)}
              add={() => setModal("add")}
              scanFolder={() => void importFolder()}
              completeMetadata={() => void completeLibraryMetadata()}
              refresh={() => void refresh()}
            />
          )}
        </main>
        <button
          type="button"
          className="gg-back-to-top"
          aria-label="返回顶部"
          title="返回顶部"
          onClick={() => {
            main.current?.focus({ preventScroll: true });
            main.current?.scrollTo({ top: 0, behavior: effectiveAppearance.reduceMotion ? "instant" : "smooth" });
          }}
        >
          <CaretDownIcon size={19} weight="bold" />
        </button>
      </div>

      <input
        ref={folderPicker}
        type="file"
        multiple
        {...{ webkitdirectory: "" }}
        hidden
        onChange={(event) => void browserFolder(event.target.files)}
      />
      {modal === "notice" && (
        <NoticeDialog close={() => void acknowledgeNotice()} />
      )}
      {modal === "add" && (
        <AddGameDialog
          close={() => setModal(null)}
          renderSearch={
            sourceReady
              ? ({ query, select, close }) => (
                  <TouchGalMatchDialog
                    title={query}
                    client={metadataClient}
                    close={close}
                    apply={async (metadata) => select(metadata)}
                    selectionOnly
                    autoSearch
                  />
                )
              : undefined
          }
          done={async (item) => {
            await refresh();
            setModal(null);
            setToast("已添加到游戏库。打开作品，即可查看故事详情。");
            void item;
          }}
        />
      )}
      {modal === "appearance" && (
        <AppearanceDialog
          appearance={appearance}
          change={adjustAppearance}
          close={() => setModal(null)}
          wallpaper={wallpaper}
        />
      )}
      {modal === "source" && (
        <TouchGalSourceDialog
          endpoint={sourceUrl}
          allowNsfw={allowNsfw}
          apiToken={sourceToken}
          close={() => setModal(null)}
          save={async (url, allow, token) => {
            await writePreference("touchgal.endpoint", url);
            await writePreference("touchgal.allowNsfw", String(allow));
            await writePreference("touchgal.token", token);
            setSourceUrl(url);
            setAllowNsfw(allow);
            setSourceToken(token);
            setModal(null);
            setToast("资料设置已保存，可在游戏库点击“补全资料”。");
          }}
        />
      )}
      {modal === "about" && <AboutDialog close={() => setModal(null)} />}
      {modal === "path-repair" && desktop && (
        <PathRepairModal
          close={() => setModal(null)}
          onApplied={refresh}
        />
      )}
      {modal === "scan" && (
        <ScanResultsDialog
          key={candidates.map((item) => item.installPath).join("|")}
          candidates={candidates}
          close={() => setModal(null)}
          importGames={importCandidates}
        />
      )}
      {removeId !== null && (
        <Modal
          title="移出游戏库？"
          subtitle="只移除收藏记录，磁盘上的游戏文件保留原样。"
          close={() => setRemoveId(null)}
        >
          <p className="gg-confirm-name">
            {games.find((item) => item.id === removeId)?.title}
          </p>
          <div className="gg-dialog-footer">
            <button
              className="gg-button gg-secondary"
              data-glass-host=""
              onClick={() => setRemoveId(null)}
            >
              <LiquidGlassSurface variant="button" material="clear" pull={false} />
              保留游戏
            </button>
            <button
              className="gg-button gg-danger"
              data-glass-host=""
              onClick={async () => {
                try {
                  await removeGame(removeId);
                  if (detailId === removeId) navigate("/library");
                  await refresh();
                  setRemoveId(null);
                  setToast("已移出游戏库，游戏文件仍在原处。");
                } catch {
                  setToast("未能移除，请重试。");
                }
              }}
            >
              <LiquidGlassSurface variant="button" material="tinted" pull={false} />
              确认移出
            </button>
          </div>
        </Modal>
      )}
      {desktop && launcher.dialogGame && (
        <LaunchDialog
          open
          game={launcher.dialogGame}
          onClose={launcher.closeDialog}
          onLaunched={() => void refresh()}
        />
      )}
      {toast && (
        <div className="gg-toast gg-glass" role="status" data-glass-host="">
          <LiquidGlassSurface variant="toast" />
          <InfoIcon size={19} />
          <span>{toast}</span>
          <button aria-label="关闭提示" onClick={() => setToast("")}>
            <XIcon size={15} />
          </button>
        </div>
      )}
    </div>
    </LiquidGlassProvider>
  );
}
