import { useMemo, type PointerEvent } from "react";
import {
  ArrowClockwiseIcon,
  ArrowRightIcon,
  BooksIcon,
  CheckCircleIcon,
  ClockCounterClockwiseIcon,
  CloudSlashIcon,
  FolderOpenIcon,
  HeartIcon,
  ListIcon,
  PlusIcon,
  SlidersHorizontalIcon,
  SparkleIcon,
  SquaresFourIcon,
} from "@phosphor-icons/react";
import { coverSrc } from "@/lib/asset";
import {
  GAME_STATUS_LABELS,
  formatPlayTime,
  type GameStatus,
} from "@/types/game";
import type { LibraryDensity, LibraryGame } from "./model";
import GameArtwork from "./GameArtwork";
import GameLaunchButton from "./GameLaunchButton";
import { useLiquidGlassContext } from "./liquid-glass/LiquidGlassContext";
import { LiquidGlassLens } from "./liquid-glass/LiquidGlassLens";
import { LiquidGlassMenu } from "./liquid-glass/LiquidGlassMenu";
import { LiquidGlassSelect } from "./liquid-glass/LiquidGlassSelect";
import { LiquidGlassSurface } from "./liquid-glass/LiquidGlassSurface";

export type LibrarySort = "added" | "recent" | "name" | "time";
export type LibraryFilter = "all" | GameStatus;
export type LibraryRoute = "library" | "favorites" | "recent" | "completed";

function recentLabel(game: LibraryGame): string {
  const date = new Date(game.visitedAt || game.lastPlayedAt || "");
  return Number.isFinite(date.getTime())
    ? `${date.getMonth() + 1} 月 ${date.getDate()} 日打开`
    : "最近打开";
}

function gameCardMeta(game: LibraryGame): string {
  if (game.source === "steam") {
    return game.playTimeSeconds > 0
      ? `Steam · ${formatPlayTime(game.playTimeSeconds)}`
      : "Steam";
  }
  return formatPlayTime(game.playTimeSeconds);
}

export default function LibraryView({
  games,
  routeGames,
  displayed,
  route,
  query,
  filter,
  view,
  sort,
  density,
  ready,
  loading,
  error,
  busy,
  sourceReady,
  metadataBatch,
  steamLaunching,
  steamRunning,
  setFilter,
  setView,
  setSort,
  setDensity,
  clearSearch,
  openGame,
  launch,
  favorite,
  add,
  scan,
  scanFolder,
  completeMetadata,
  refresh,
}: {
  games: LibraryGame[];
  routeGames: LibraryGame[];
  displayed: LibraryGame[];
  route: LibraryRoute;
  query: string;
  filter: LibraryFilter;
  view: "grid" | "list";
  sort: LibrarySort;
  density: LibraryDensity;
  ready: boolean;
  loading: boolean;
  error: string;
  busy: boolean;
  sourceReady: boolean;
  metadataBatch: boolean;
  steamLaunching: number[];
  steamRunning: number[];
  setFilter: (value: LibraryFilter) => void;
  setView: (value: "grid" | "list") => void;
  setSort: (value: LibrarySort) => void;
  setDensity: (value: LibraryDensity) => void;
  clearSearch: () => void;
  openGame: (game: LibraryGame) => void;
  launch: (game: LibraryGame) => void;
  favorite: (game: LibraryGame) => void;
  add: () => void;
  scan: () => void;
  scanFolder: () => void;
  completeMetadata: () => void;
  refresh: () => void;
}) {
  const { appearance } = useLiquidGlassContext();
  const recent = useMemo(
    () =>
      games
        .filter((game) => game.visitedAt || game.lastPlayedAt)
        .sort((a, b) =>
          (b.visitedAt || b.lastPlayedAt || "").localeCompare(
            a.visitedAt || a.lastPlayedAt || "",
          ),
        )
        .slice(0, 3),
    [games],
  );
  const [heroRecent, ...otherRecent] = recent;
  const heroBackdrop = heroRecent
    ? heroRecent.screenshots[0] ||
      coverSrc(heroRecent.customCoverPath || heroRecent.coverPath)
    : undefined;
  const titles = {
    library: "收藏每一场心动",
    favorites: "把喜欢，留在这里",
    recent: "接着上次的故事",
    completed: "那些走完的旅程",
  };
  const descriptions = {
    library: "你的游戏，你的节奏。下一段故事，就在这里。",
    favorites: "那些让你舍不得忘记的世界。",
    recent: "熟悉的故事，随时可以再出发。",
    completed: "每一段走过的旅程，都值得好好收藏。",
  };
  const showRecent =
    route === "library" &&
    !query &&
    filter === "all" &&
    recent.length > 0 &&
    !loading;

  function handleCardPointerMove(event: PointerEvent<HTMLElement>) {
    if (appearance.reduceMotion) return;
    const card = event.currentTarget;
    const rect = card.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    card.style.setProperty("--gg-spot-x", `${x.toFixed(1)}%`);
    card.style.setProperty("--gg-spot-y", `${y.toFixed(1)}%`);
  }

  function handleCardPointerLeave(event: PointerEvent<HTMLElement>) {
    event.currentTarget.style.removeProperty("--gg-spot-x");
    event.currentTarget.style.removeProperty("--gg-spot-y");
  }

  return (
    <div className="gg-library-view" data-density={density}>
      <section className="gg-collection-heading">
        <div>
          <span className="gg-section-kicker">YOUR STORY COLLECTION</span>
          <h1>
            {titles[route]}
            <span>。</span>
          </h1>
          <p>{descriptions[route]}</p>
        </div>
        <div className="gg-collection-actions">
          <LiquidGlassMenu
            className="gg-import-menu"
            triggerClassName="gg-button gg-secondary"
            triggerContent={
              <>
                <FolderOpenIcon size={18} />
                <span>导入游戏</span>
              </>
            }
            menuAriaLabel="导入游戏方式"
            align="right"
            preferredSide="bottom"
            minWidth={232}
            items={[
              {
                kind: "action",
                id: "auto-scan",
                label: "自动查找",
                description: "发现本地与 Steam 游戏",
                icon: <SparkleIcon size={18} />,
                disabled: busy,
                onSelect: scan,
              },
              {
                kind: "action",
                id: "scan-folder",
                label: "扫描文件夹",
                description: "选择自己的游戏目录",
                icon: <FolderOpenIcon size={18} />,
                disabled: busy,
                onSelect: scanFolder,
              },
            ]}
          />
          <button
            className="gg-button gg-primary"
            data-glass-host=""
            onClick={add}
          >
            <LiquidGlassSurface variant="button" material="tinted" />
            <PlusIcon size={18} weight="bold" />
            添加游戏
          </button>
        </div>
      </section>

      {showRecent && heroRecent && (
        <section className="gg-recent-section" aria-label="最近打开">
          <div className="gg-section-title">
            <h2>
              <ClockCounterClockwiseIcon size={18} />
              最近打开
            </h2>
            <span>熟悉的故事，一键出发</span>
          </div>
          <div
            className={`gg-recent-showcase ${otherRecent.length === 0 ? "is-single" : ""}`}
          >
            <article className="gg-spotlight-card gg-glass" data-glass-host="">
              <LiquidGlassSurface variant="spotlight" />
              {heroBackdrop && (
                <div
                  className="gg-spotlight-backdrop"
                  style={{ backgroundImage: `url("${heroBackdrop}")` }}
                  aria-hidden="true"
                />
              )}
              <button
                className="gg-spotlight-poster"
                onClick={() => openGame(heroRecent)}
                aria-label={`查看最近打开的 ${heroRecent.title}`}
              >
                <GameArtwork game={heroRecent} />
              </button>
              <div className="gg-spotlight-copy">
                <div className="gg-spotlight-kicker">
                  <span>{recentLabel(heroRecent)}</span>
                  {heroRecent.developer && <span>{heroRecent.developer}</span>}
                </div>
                <button
                  className="gg-spotlight-title"
                  onClick={() => openGame(heroRecent)}
                  title={heroRecent.title}
                >
                  {heroRecent.title}
                </button>
                <p className="gg-spotlight-meta">
                  {GAME_STATUS_LABELS[heroRecent.status]} ·{" "}
                  {gameCardMeta(heroRecent)}
                </p>
                <div className="gg-spotlight-actions">
                  <GameLaunchButton
                    game={heroRecent}
                    launch={() => launch(heroRecent)}
                    pending={steamLaunching.includes(heroRecent.id)}
                    steamRunning={steamRunning.includes(heroRecent.id)}
                    label="继续故事"
                  />
                  <button
                    type="button"
                    className="gg-button gg-secondary"
                    data-glass-host=""
                    onClick={() => openGame(heroRecent)}
                  >
                    <LiquidGlassSurface variant="button" material="clear" />
                    查看详情
                    <ArrowRightIcon size={15} />
                  </button>
                </div>
              </div>
            </article>
            {otherRecent.length > 0 && (
              <div className="gg-recent-side">
                {otherRecent.map((game) => (
                  <article
                    key={game.id}
                    className="gg-recent-card gg-glass"
                    data-glass-host=""
                  >
                    <LiquidGlassSurface variant="card" />
                    <button
                      className="gg-recent-open"
                      onClick={() => openGame(game)}
                      aria-label={`查看最近打开的 ${game.title}`}
                    >
                      <GameArtwork game={game} />
                    </button>
                    <div className="gg-recent-copy">
                      <button
                        className="gg-recent-name"
                        onClick={() => openGame(game)}
                        title={game.title}
                      >
                        {game.title}
                      </button>
                      <span>{recentLabel(game)}</span>
                      <GameLaunchButton
                        game={game}
                        launch={() => launch(game)}
                        pending={steamLaunching.includes(game.id)}
                        steamRunning={steamRunning.includes(game.id)}
                        compact
                      />
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <section className="gg-shelf gg-glass" aria-label="游戏库" data-glass-host="">
        <LiquidGlassSurface variant="card" />
        <header className="gg-shelf-header">
          <div className="gg-section-title">
            <h2>
              <BooksIcon size={20} />
              {route === "library"
                ? "我的游戏"
                : route === "favorites"
                  ? "心动收藏"
                  : route === "recent"
                    ? "最近游玩"
                    : "已通关"}
              <span className="gg-count">{routeGames.length}</span>
            </h2>
          </div>
          <button
            className="gg-text-button gg-metadata-action"
            disabled={!sourceReady || !games.length}
            onClick={completeMetadata}
          >
            <SparkleIcon size={16} />
            {metadataBatch ? "停止补全" : "补全资料"}
          </button>
        </header>
        <div className="gg-shelf-controls">
          <div
            className="gg-filter-pills"
            role="group"
            aria-label="游玩状态筛选"
            data-glass-host=""
          >
            <LiquidGlassLens value={filter} />
            {(
              [
                ["all", "全部"],
                ["playing", "游玩中"],
                ["unplayed", "待开始"],
                ["completed", "已通关"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                aria-pressed={filter === value}
                data-glass-option=""
                className={filter === value ? "selected" : ""}
                onClick={() => setFilter(value)}
              >
                {filter === value && (
                  <span
                    className="gg-lens-highlight"
                    data-glass-highlight=""
                    aria-hidden="true"
                  />
                )}
                <span className="gg-lens-label">
                  {label}
                  <span>
                    {value === "all"
                      ? routeGames.length
                      : routeGames.filter((game) => game.status === value).length}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <div className="gg-shelf-options">
            <LiquidGlassSelect
              className="gg-sort-select"
              ariaLabel="游戏排序"
              icon={<SlidersHorizontalIcon size={15} />}
              disabled={!ready}
              value={sort}
              options={[
                { key: "added", label: "最近添加" },
                { key: "recent", label: "最近打开" },
                { key: "name", label: "名称排序" },
                { key: "time", label: "游玩时长" },
              ]}
              onChange={(next) => setSort(next as LibrarySort)}
            />
            {view === "grid" && (
              <div
                className="gg-density-control"
                role="group"
                aria-label="封面大小"
                data-glass-host=""
              >
                <LiquidGlassLens value={density} disabled={!ready} />
                {(
                  [
                    ["compact", "小封面"],
                    ["large", "大封面"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={density === value}
                    data-glass-option=""
                    className={density === value ? "selected" : ""}
                    disabled={!ready}
                    onClick={() => setDensity(value)}
                  >
                    {density === value && (
                      <span
                        className="gg-lens-highlight"
                        data-glass-highlight=""
                        aria-hidden="true"
                      />
                    )}
                    <span className="gg-lens-label">{label}</span>
                  </button>
                ))}
              </div>
            )}
            <div
              className="gg-view-toggle"
              role="group"
              aria-label="展示方式"
              data-glass-host=""
            >
              <LiquidGlassLens value={view} disabled={!ready} />
              <button
                aria-label="封面网格"
                aria-pressed={view === "grid"}
                data-glass-option=""
                className={view === "grid" ? "selected" : ""}
                disabled={!ready}
                onClick={() => setView("grid")}
              >
                {view === "grid" && (
                  <span
                    className="gg-lens-highlight"
                    data-glass-highlight=""
                    aria-hidden="true"
                  />
                )}
                <span className="gg-lens-label">
                  <SquaresFourIcon size={18} />
                </span>
              </button>
              <button
                aria-label="列表视图"
                aria-pressed={view === "list"}
                data-glass-option=""
                className={view === "list" ? "selected" : ""}
                disabled={!ready}
                onClick={() => setView("list")}
              >
                {view === "list" && (
                  <span
                    className="gg-lens-highlight"
                    data-glass-highlight=""
                    aria-hidden="true"
                  />
                )}
                <span className="gg-lens-label">
                  <ListIcon size={19} />
                </span>
              </button>
            </div>
          </div>
        </div>
        {query && (
          <div className="gg-search-summary" role="status">
            “{query}” 的搜索结果 · {displayed.length} 部
            <button className="gg-text-button" onClick={clearSearch}>
              清空搜索
            </button>
          </div>
        )}
        {error ? (
          <div className="gg-empty">
            <CloudSlashIcon size={40} weight="light" />
            <h3>{error}</h3>
            <button
              className="gg-button gg-secondary"
              data-glass-host=""
              onClick={refresh}
            >
              <LiquidGlassSurface variant="button" material="clear" />
              <ArrowClockwiseIcon size={17} />
              重新读取
            </button>
          </div>
        ) : loading ? (
          <div
            className="gg-loading-library"
            aria-label="正在读取游戏库"
            role="status"
          >
            <ArrowClockwiseIcon size={22} className="gg-spin" />
            正在整理你的故事…
          </div>
        ) : !displayed.length ? (
          <div className="gg-empty">
            <div className="gg-empty-icon">
              <BooksIcon size={48} weight="duotone" />
              <SparkleIcon size={16} />
            </div>
            <h3>
              {query || filter !== "all"
                ? "暂时没有找到这段故事"
                : route === "favorites"
                  ? "为喜欢的故事，留一个位置"
                  : route === "recent"
                    ? "下一次相遇，值得期待"
                    : route === "completed"
                      ? "每一个结局，都值得收藏"
                      : "第一段故事，从这里开始"}
            </h3>
            <p>
              {query || filter !== "all"
                ? "换个关键词，或看看其他游玩状态。"
                : route === "favorites"
                  ? "点击游戏上的爱心，就能在这里找到它。"
                  : route === "recent"
                    ? "打开过的故事，会在这里等你回来。"
                    : route === "completed"
                      ? "在游戏详情中，自行标记已通关的作品。"
                      : "添加本地游戏，让喜欢的世界触手可及。"}
            </p>
            {query || filter !== "all" ? (
              <button
                className="gg-button gg-secondary"
                data-glass-host=""
                onClick={() => {
                  clearSearch();
                  setFilter("all");
                }}
              >
                <LiquidGlassSurface variant="button" material="clear" />
                查看全部游戏
                <ArrowRightIcon size={17} />
              </button>
            ) : (
              route === "library" && (
                <div className="gg-empty-actions">
                  <button
                    className="gg-button gg-primary"
                    data-glass-host=""
                    onClick={add}
                  >
                    <LiquidGlassSurface variant="button" material="tinted" />
                    <PlusIcon size={17} />
                    添加第一部游戏
                  </button>
                  <button
                    className="gg-button gg-secondary"
                    data-glass-host=""
                    onClick={scanFolder}
                    disabled={busy}
                  >
                    <LiquidGlassSurface variant="button" material="clear" />
                    <FolderOpenIcon size={18} />
                    扫描文件夹
                  </button>
                </div>
              )
            )}
          </div>
        ) : (
          <div
            className={`gg-collection-grid ${view === "list" ? "is-list" : ""}`}
          >
            {displayed.map((game) => {
              const isSteamActive = steamRunning.includes(game.id);
              return (
                <article
                  key={game.id}
                  className={`gg-collection-card ${game.favorite ? "has-favorite" : ""} ${isSteamActive ? "is-running" : ""}`}
                  onPointerMove={handleCardPointerMove}
                  onPointerLeave={handleCardPointerLeave}
                >
                  <div className="gg-card-media">
                    <button
                      className="gg-card-open"
                      onClick={() => openGame(game)}
                      aria-label={`查看 ${game.title}`}
                    >
                      <GameArtwork game={game} />
                    </button>
                    {view === "grid" && (
                      <div className="gg-card-quick-launch">
                        <GameLaunchButton
                          game={game}
                          launch={() => launch(game)}
                          pending={steamLaunching.includes(game.id)}
                          steamRunning={isSteamActive}
                          compact
                          iconOnly
                          glass={false}
                        />
                      </div>
                    )}
                  </div>
                  <button
                    className="gg-card-caption-btn"
                    onClick={() => openGame(game)}
                    aria-label={`打开 ${game.title} 详情`}
                  >
                    <span className="gg-card-description">
                      <strong title={game.title}>{game.title}</strong>
                      <span className="gg-card-meta">
                        <span className={`gg-game-state is-${game.status}`}>
                          <i className="gg-state-dot" aria-hidden="true" />
                          {game.status === "completed" && (
                            <CheckCircleIcon size={12} />
                          )}
                          {GAME_STATUS_LABELS[game.status]}
                        </span>
                        <span>{gameCardMeta(game)}</span>
                      </span>
                    </span>
                  </button>
                  <button
                    className={`gg-card-favorite ${game.favorite ? "is-favorite" : ""}`}
                    aria-label={`${game.favorite ? "取消收藏" : "收藏"} ${game.title}`}
                    aria-pressed={Boolean(game.favorite)}
                    title={game.favorite ? "取消收藏" : "收藏"}
                    onClick={() => favorite(game)}
                  >
                    <HeartIcon
                      size={16}
                      weight={game.favorite ? "fill" : "regular"}
                    />
                  </button>
                  {view === "list" && (
                    <div className="gg-card-launch">
                      <GameLaunchButton
                        game={game}
                        launch={() => launch(game)}
                        pending={steamLaunching.includes(game.id)}
                        steamRunning={isSteamActive}
                        compact
                        glass={false}
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
        <footer className="gg-shelf-footer">
          <span>
            <span className="gg-status-dot" />
            打开即记为游玩中，通关由你决定。
          </span>
          <span>{displayed.length} 部作品</span>
        </footer>
      </section>
    </div>
  );
}
