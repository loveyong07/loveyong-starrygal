import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowClockwiseIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CaretDownIcon,
  CheckIcon,
  DesktopIcon,
  FolderOpenIcon,
  GithubLogoIcon,
  MagnifyingGlassIcon,
  MoonStarsIcon,
  PaletteIcon,
  PlusIcon,
  SunIcon,
  XIcon,
} from "@phosphor-icons/react";
import { BRAND } from "@/lib/brand";
import { GLASS_PRESETS, resetAppearance } from "./appearance";
import { WallpaperChoices } from "./WallpaperChoices";
import { moveGlassSelection } from "./studio-motion";
import type { WallpaperControls } from "./useStudioAppearance";
import {
  addGame,
  desktop,
  folderFromPath,
  titleFromPath,
  type Appearance,
} from "./library";
import { LiquidGlassLens } from "./liquid-glass/LiquidGlassLens";
import { LiquidGlassSlider } from "./liquid-glass/LiquidGlassSlider";
import { LiquidGlassSurface } from "./liquid-glass/LiquidGlassSurface";
import { LiquidGlassSwitch } from "./liquid-glass/LiquidGlassSwitch";
import { NOTICE_TEXT, NOTICE_UPDATES, extras, type LibraryGame } from "./model";
import type { DiscoveredGame } from "./discovery";
import type { GameMetadata } from "./metadata";
import "./notice.css";

export function Modal({
  title,
  subtitle,
  close,
  children,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  const headingId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => {
      el?.close();
      queueMicrotask(() => {
        if (
          !document.querySelector("dialog[open]") &&
          returnFocus.current?.isConnected
        )
          returnFocus.current.focus({ preventScroll: true });
      });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      aria-describedby={subtitle ? descriptionId : undefined}
      className={["gg-dialog", wide && "gg-dialog-wide"]
        .filter(Boolean)
        .join(" ")}
      data-glass-host=""
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const r = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < r.left ||
          event.clientX > r.right ||
          event.clientY < r.top ||
          event.clientY > r.bottom
        )
          close();
      }}
    >
      <LiquidGlassSurface variant="dialog" />
      <div className="gg-dialog-inner">
        <header className="gg-dialog-heading">
          <div>
            <h2 id={headingId}>{title}</h2>
            {subtitle && <p id={descriptionId}>{subtitle}</p>}
          </div>
          <button
            className="gg-icon-button"
            aria-label="关闭对话框"
            onClick={close}
          >
            <XIcon size={20} />
          </button>
        </header>
        <div className="gg-dialog-body">{children}</div>
      </div>
    </dialog>
  );
}

export function NoticeDialog({ close }: { close: () => void }) {
  return (
    <Modal title="公告" close={close}>
      <div className="gg-release-sheet">
        <div className="gg-release-intro">
          <img src={BRAND.icon} alt={BRAND.name} width={74} height={74} />
          <div>
            <p className="gg-notice-title">让喜欢的故事，自由相遇。</p>
            <p className="gg-notice-text">{NOTICE_TEXT}</p>
          </div>
        </div>
        <section className="gg-notice-updates">
          <h3>
            {BRAND.version.includes("-") ? "重大更新预览" : "本次更新"}
            <small>v{BRAND.version}</small>
          </h3>
          <ul>
            {NOTICE_UPDATES.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
        <div className="gg-notice-license">
          <CheckIcon size={16} aria-hidden="true" />
          GPL-3.0-only · 完全开源 · 免费使用
        </div>
        <div className="gg-dialog-footer">
          <small>可在「更多 → 公告」中重新查看。</small>
          <button
            className="gg-button gg-primary"
            data-glass-host=""
            onClick={close}
          >
            <LiquidGlassSurface variant="button" material="tinted" pull={false} />
            我已了解，进入游戏库
            <ArrowRightIcon size={16} />
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function AppearanceDialog({
  appearance,
  change,
  close,
  wallpaper,
}: {
  appearance: Appearance;
  change: (value: Partial<Appearance>) => void;
  close: () => void;
  wallpaper: WallpaperControls;
}) {
  // Re-measure a traveling selection if the single-column breakpoint is
  // crossed mid-swipe; the in-flight canvas still has its old dimensions.
  const [compact, setCompact] = useState(() => window.innerWidth <= 780);
  useEffect(() => {
    const layout = window.matchMedia("(max-width: 780px)");
    const changed = () => setCompact(layout.matches);
    layout.addEventListener("change", changed);
    return () => layout.removeEventListener("change", changed);
  }, []);
  return (
    <Modal title="外观与玻璃" close={close} wide>
      <div className="gg-appearance-controls">
        <WallpaperChoices
          appearance={appearance}
          change={change}
          wallpaper={wallpaper}
          compact={compact}
        />
        <div className="gg-material-options" role="group" aria-label="玻璃预设">
          {GLASS_PRESETS.map((preset) => (
            <button
              key={preset.name}
              aria-pressed={Object.entries(preset.values).every(
                ([key, value]) => appearance[key as keyof Appearance] === value,
              )}
              onClick={() => change({ ...preset.values })}
            >
              <span
                className={`gg-material-swatch material-${preset.name === "通透" ? "clear" : preset.name === "柔和" ? "soft" : "read"}`}
              />
              <strong>{preset.name}</strong>
              <small>{preset.description}</small>
            </button>
          ))}
        </div>
        <div className="gg-appearance-grid">
          <section className="gg-material-sliders" aria-label="透明度与柔焦">
            <h3>玻璃参数</h3>
            <LiquidGlassSlider
              id="glass-opacity"
              title="玻璃不透明度"
              value={appearance.opacity}
              onChange={(opacity) => change({ opacity })}
            />
            <LiquidGlassSlider
              id="wallpaper-opacity"
              title="背景不透明度"
              value={appearance.wallpaperOpacity}
              onChange={(wallpaperOpacity) => change({ wallpaperOpacity })}
            />
            <LiquidGlassSlider
              id="content-opacity"
              title="正文底色强度"
              value={appearance.contentOpacity}
              onChange={(contentOpacity) => change({ contentOpacity })}
            />
            <LiquidGlassSlider
              id="glass-blur"
              title="玻璃柔焦"
              value={appearance.blur}
              max={24}
              suffix="px"
              onChange={(blur) => change({ blur })}
            />
          </section>
          <section className="gg-material-personal" aria-label="个性化外观">
            <h3>主题与动态</h3>
            <div className="gg-settings-label">
              <MoonStarsIcon size={16} />
              外观模式
            </div>
            <div
              className="gg-theme-options"
              role="group"
              aria-label="外观模式"
              onKeyDown={moveGlassSelection}
              data-glass-host=""
            >
              <LiquidGlassLens
                key={`${compact}-${appearance.palette}`}
                value={appearance.themeMode}
              />
              {(
                [
                  ["light", "晴昼", SunIcon],
                  ["dark", "星夜", MoonStarsIcon],
                  ["system", "跟随系统", DesktopIcon],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={appearance.themeMode === value}
                  data-glass-option=""
                  className={appearance.themeMode === value ? "selected" : ""}
                  onClick={() => change({ themeMode: value })}
                >
                  {appearance.themeMode === value && (
                    <span
                      className="gg-lens-highlight"
                      data-glass-highlight=""
                      aria-hidden="true"
                    />
                  )}
                  <span className="gg-lens-label">
                    <Icon size={14} />
                    {label}
                  </span>
                </button>
              ))}
            </div>
            <div className="gg-settings-label gg-palette-label">
              <PaletteIcon size={16} />
              主题色
            </div>
            <div
              className="gg-color-options"
              data-glass-host=""
              role="group"
              aria-label="主题色"
              onKeyDown={moveGlassSelection}
            >
              <LiquidGlassLens
                key={`${compact}-${appearance.themeMode}`}
                value={appearance.palette}
              />
              {(
                [
                  ["blue", "晴空蓝"],
                  ["lilac", "雾凇紫"],
                  ["rose", "初樱粉"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  aria-pressed={appearance.palette === value}
                  data-glass-option=""
                  className={appearance.palette === value ? "selected" : ""}
                  onClick={() => change({ palette: value })}
                >
                  {appearance.palette === value && (
                    <span
                      className="gg-lens-highlight"
                      data-glass-highlight=""
                      aria-hidden="true"
                    />
                  )}
                  <span className="gg-lens-label">
                    <i data-color={value} />
                    {label}
                  </span>
                </button>
              ))}
            </div>
            <div className="gg-setting-row">
              <div>
                <strong>星光微动</strong>
                <p>让光点慢慢经过。</p>
              </div>
              <LiquidGlassSwitch
                ariaLabel="星光微动"
                checked={appearance.particles}
                onChange={(particles) => change({ particles })}
              />
            </div>
            <div className="gg-setting-row">
              <div>
                <strong>减少动态效果</strong>
                <p>静止星光，简化切换与过渡。</p>
              </div>
              <LiquidGlassSwitch
                ariaLabel="减少动态效果"
                checked={appearance.reduceMotion}
                onChange={(reduceMotion) => change({ reduceMotion })}
              />
            </div>
          </section>
        </div>
      </div>
      <div className="gg-dialog-footer">
        <button
          className="gg-text-button"
          disabled={wallpaper.saving}
          onClick={() => change(resetAppearance(appearance))}
        >
          <ArrowClockwiseIcon size={16} />
          恢复默认
        </button>
        <small>设置自动保存在本机</small>
        <button
          className="gg-button gg-primary"
          data-glass-host=""
          disabled={wallpaper.saving}
          onClick={close}
        >
          <LiquidGlassSurface variant="button" material="tinted" pull={false} />
          完成
          <CheckIcon size={16} />
        </button>
      </div>
    </Modal>
  );
}

export function AboutDialog({ close }: { close: () => void }) {
  return (
    <Modal
      title={BRAND.name}
      subtitle="A little place for your favorite worlds."
      close={close}
    >
      <div className="gg-about-mark">
        <img
          src={BRAND.icon}
          alt="StarryGal 人物抱星图标"
          width={64}
          height={64}
        />
        <div>
          <strong>让喜欢的故事，有自己的位置。</strong>
          <p>Tauri 2 · Rust · React · TypeScript · SQLite</p>
        </div>
      </div>
      <div className="gg-attribution">
        <h3>致谢与开源</h3>
        <p>
          基于 morilove37 / KoiPage 修改，保留 GPL-3.0-only
          许可证和原作者署名；资料接口设计参考 KunMoe /
          kun-touchgal-next。感谢两项开源项目。
        </p>
        <a
          href="https://github.com/morilove37/KoiPage"
          target="_blank"
          rel="noreferrer"
        >
          <GithubLogoIcon size={17} />
          morilove37 / KoiPage
          <ArrowUpRightIcon size={14} />
        </a>
        <a
          href="https://github.com/KunMoe/kun-touchgal-next"
          target="_blank"
          rel="noreferrer"
        >
          <GithubLogoIcon size={17} />
          KunMoe / kun-touchgal-next
          <ArrowUpRightIcon size={14} />
        </a>
        <p>
          免费开源，不附带担保。完整许可见源码中的 LICENSE。游戏资料由 TouchGal
          官方元数据 API 提供；液态玻璃光学引擎采用 MIT 许可的 bilalgursen /
          liquid-glass 着色器方案。
        </p>
      </div>
      <div className="gg-dialog-footer">
        <small>v{BRAND.version} · GPL-3.0-only</small>
        <button className="gg-button gg-primary" data-glass-host="" onClick={close}>
          <LiquidGlassSurface variant="button" material="tinted" pull={false} />
          回到故事里
          <ArrowRightIcon size={16} />
        </button>
      </div>
    </Modal>
  );
}

export function AddGameDialog({
  close,
  done,
  renderSearch,
}: {
  close: () => void;
  done: (game: LibraryGame) => Promise<void>;
  renderSearch?: (props: {
    query: string;
    select: (metadata: GameMetadata) => void;
    close: () => void;
  }) => ReactNode;
}) {
  const [title, setTitle] = useState("");
  const [path, setPath] = useState("");
  const [args, setArgs] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [searching, setSearching] = useState(false);
  const [selectedMetadata, setSelectedMetadata] = useState<GameMetadata | null>(
    null,
  );
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!desktop) return;
    let active = true;
    let stop: (() => void) | undefined;
    void import("@tauri-apps/api/webview")
      .then(({ getCurrentWebview }) =>
        getCurrentWebview().onDragDropEvent((event) => {
          if (!active || event.payload.type !== "drop") return;
          const executable = event.payload.paths.find((file) =>
            /\.exe$/i.test(file),
          );
          if (executable) acceptFile(executable);
          else setError("请拖入 .exe 游戏主程序。");
        }),
      )
      .then((unlisten) => {
        if (active) stop = unlisten;
        else unlisten();
      })
      .catch(() => {
        /* The file picker and manual path remain available. */
      });
    return () => {
      active = false;
      stop?.();
    };
  }, []);
  function acceptFile(name: string) {
    if (!/\.exe$/i.test(name)) {
      setError("请选择 .exe 游戏主程序。");
      return;
    }
    setPath(name);
    {
      const base = titleFromPath(name);
      setTitle(
        (current) =>
          current ||
          (/^(game|start|play)$/i.test(base)
            ? name.split(/[\\/]/).slice(-2, -1)[0] || base
            : base),
      );
    }
    setError("");
  }
  async function pick() {
    if (!desktop) {
      picker.current?.click();
      return;
    }
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const file = await open({
        multiple: false,
        title: "选择游戏主程序",
        filters: [{ name: "游戏主程序", extensions: ["exe"] }],
      });
      if (typeof file === "string") acceptFile(file);
    } catch {
      setError("未能打开文件选择器，请手动填写启动路径。");
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!title.trim()) {
      setError("请填写游戏的正确名称。");
      return;
    }
    if (!/\.exe$/i.test(path.trim())) {
      setError("请填写以 .exe 结尾的游戏启动路径。");
      return;
    }
    if (desktop && !/^(?:[a-z]:[\\/]|\\\\)/i.test(path.trim())) {
      setError("桌面版需要完整的游戏启动路径。");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (desktop) {
        const { inspectExeFile } = await import("@/lib/db");
        await inspectExeFile(path.trim());
      }
      await done(
        await addGame({
          ...(selectedMetadata
            ? {
                ...extras(selectedMetadata),
                originalTitle: selectedMetadata.originalTitle || null,
                coverPath: selectedMetadata.coverUrl || null,
                description: selectedMetadata.description || null,
                developer: selectedMetadata.developer || null,
                releaseDate: selectedMetadata.releaseDate || null,
              }
            : {}),
          title: title.trim(),
          installPath: folderFromPath(path.trim()),
          exePath: path.trim(),
          launchArgs: args.trim() || null,
        }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  }
  if (searching && renderSearch) {
    return renderSearch({
      query: title,
      select: (metadata) => {
        if (!metadata.title?.trim())
          throw new Error("条目缺少游戏名称，请重新选择。");
        setTitle(metadata.title.trim());
        setSelectedMetadata(metadata);
        setError("");
      },
      close: () => setSearching(false),
    });
  }
  return (
    <Modal
      title="收藏一段新故事"
      subtitle="可先用部分名称搜索作品，确认后再添加本地游戏。"
      close={close}
    >
      <form onSubmit={(event) => void submit(event)}>
        <ol className="gg-import-steps" aria-label="添加步骤">
          <li className={path ? "done" : "active"}>
            <span>1</span>选择程序
          </li>
          <li className={title.trim() ? "done" : ""}>
            <span>2</span>核对名称与资料
          </li>
          <li>
            <span>3</span>加入收藏
          </li>
        </ol>
        <button
          type="button"
          className="gg-file-drop"
          onClick={() => void pick()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const file = event.dataTransfer.files[0];
            if (file) acceptFile(file.name);
          }}
        >
          <FolderOpenIcon size={34} weight="duotone" />
          <strong>{path ? titleFromPath(path) : "选择游戏主程序"}</strong>
          <span>点击选择，或将 .exe 文件拖到这里</span>
          <small>所有文件仅在本机处理</small>
        </button>
        <input
          ref={picker}
          type="file"
          accept=".exe"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) acceptFile(file.name);
          }}
        />
        <div className="gg-game-name-field">
          <label className="gg-field">
            游戏名称
            <input
              autoComplete="off"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setSelectedMetadata(null);
              }}
              placeholder="完整名称或部分关键词，搜索至少 3 个字符"
              required
              maxLength={250}
            />
          </label>
          <button
            type="button"
            className="gg-button gg-secondary"
            data-glass-host=""
            disabled={
              saving ||
              !renderSearch ||
              [...title.trim()].length < 3 ||
              [...title.trim()].length > 100
            }
            onClick={() => setSearching(true)}
          >
            <LiquidGlassSurface variant="button" material="clear" pull={false} />
            <MagnifyingGlassIcon size={17} />
            搜索作品
          </button>
        </div>
        <p
          className="gg-field-note"
          role={selectedMetadata ? "status" : undefined}
        >
          {selectedMetadata
            ? `已选择“${selectedMetadata.title}”，添加时会一并保存资料。`
            : "输入至少 3 个字符的名称片段、外文词语或别名，搜索并选择正确作品。"}
        </p>
        <label className="gg-field">
          启动路径
          <input
            autoComplete="off"
            value={path}
            onChange={(event) => setPath(event.target.value)}
            placeholder="D:\Games\作品名称\Game.exe"
            required
          />
        </label>
        <details className="gg-advanced">
          <summary>
            更多启动选项
            <CaretDownIcon size={13} />
          </summary>
          <label className="gg-field">
            启动参数
            <input
              value={args}
              onChange={(event) => setArgs(event.target.value)}
              placeholder="可选"
            />
          </label>
        </details>
        {!desktop && (
          <p className="gg-field-note">
            网页预览可保存条目和查看详情；启动游戏、自动扫描需要桌面版。
          </p>
        )}
        {error && (
          <p className="gg-form-error" role="alert">
            {error}
          </p>
        )}
        <div className="gg-dialog-footer">
          <button
            type="button"
            className="gg-button gg-secondary"
            data-glass-host=""
            onClick={close}
          >
            <LiquidGlassSurface variant="button" material="clear" pull={false} />
            再等等
          </button>
          <button
            type="submit"
            className="gg-button gg-primary"
            data-glass-host=""
            disabled={saving || !title.trim() || !path.trim()}
            aria-busy={saving}
          >
            <LiquidGlassSurface variant="button" material="tinted" pull={false} />
            {saving ? "添加中…" : "加入我的游戏库"}
            <PlusIcon size={17} />
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ScanResultsDialog({
  candidates,
  close,
  importGames,
}: {
  candidates: DiscoveredGame[];
  close: () => void;
  importGames: (games: DiscoveredGame[]) => Promise<void>;
}) {
  const [items, setItems] = useState(() =>
    candidates.map((game) => ({ ...game, checked: game.recognized })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const count = items.filter((game) => game.checked).length;
  return (
    <Modal
      wide
      title="发现这些本地故事"
      subtitle="核对名称和目录后再导入；可取消不需要的条目。扫描不会直接修改游戏库。"
      close={close}
    >
      <div className="gg-scan-summary">
        <span>{items.length} 部待确认</span>
        <button
          className="gg-text-button"
          onClick={() =>
            setItems(
              items.map((item) => ({
                ...item,
                checked: count !== items.length,
              })),
            )
          }
        >
          {count === items.length ? "取消全选" : "选择全部"}
        </button>
      </div>
      <div className="gg-scan-list">
        {items.map((game, index) => (
          <div className="gg-scan-item" key={game.installPath}>
            <input
              type="checkbox"
              aria-label={"导入 " + game.title}
              checked={game.checked}
              onChange={(event) =>
                setItems(
                  items.map((item, i) =>
                    i === index
                      ? { ...item, checked: event.target.checked }
                      : item,
                  ),
                )
              }
            />
            <div>
              <input
                aria-label={"游戏名称 " + (index + 1)}
                value={game.title}
                maxLength={250}
                onChange={(event) =>
                  setItems(
                    items.map((item, i) =>
                      i === index
                        ? { ...item, title: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <small title={game.installPath}>{game.installPath}</small>
            </div>
            <span
              className={
                "gg-source-pill " + (game.source === "steam" ? "steam" : "")
              }
            >
              {game.source === "steam" ? "Steam" : "本地"}
            </span>
          </div>
        ))}
      </div>
      {error && (
        <p className="gg-form-error" role="alert">
          {error}
        </p>
      )}
      <div className="gg-dialog-footer">
        <button
          className="gg-button gg-secondary"
          data-glass-host=""
          onClick={close}
          disabled={busy}
        >
          <LiquidGlassSurface variant="button" material="clear" pull={false} />
          稍后整理
        </button>
        <button
          className="gg-button gg-primary"
          data-glass-host=""
          disabled={!count || busy}
          onClick={() => {
            const selected = items.filter((item) => item.checked);
            if (selected.some((item) => !item.title.trim())) {
              setError("请为每部选中的游戏填写正确名称。");
              return;
            }
            setBusy(true);
            void importGames(selected).catch((cause) => {
              setError(cause instanceof Error ? cause.message : String(cause));
              setBusy(false);
            });
          }}
        >
          <LiquidGlassSurface variant="button" material="tinted" pull={false} />
          {busy ? "导入中…" : "导入选中游戏 (" + count + ")"}
          <PlusIcon size={16} />
        </button>
      </div>
    </Modal>
  );
}
