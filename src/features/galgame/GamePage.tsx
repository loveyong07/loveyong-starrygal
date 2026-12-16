import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ArchiveBoxIcon,
  ArrowLeftIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CheckCircleIcon,
  CheckIcon,
  ClockCounterClockwiseIcon,
  HeartIcon,
  ImageSquareIcon,
  PencilSimpleIcon,
  PlayIcon,
  SlidersHorizontalIcon,
  TagIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import {
  launchProfileGet,
  type EffectiveLaunchProfile,
} from "@/features/launch/profile-api";
import { coverSrc } from "@/lib/asset";
import { gameCoverImport } from "@/lib/db";
import { formatPlayTime, type PlaySession } from "@/types/game";
import GameLaunchButton from "./GameLaunchButton";
import { useStorySwipe } from "./useStorySwipe";
import { wrapIndex } from "./studio-interactions";
import { useLiquidGlassContext } from "./liquid-glass/LiquidGlassContext";
import { desktop, savePreviewCover } from "./library";
import { LiquidGlassSurface } from "./liquid-glass/LiquidGlassSurface";
import type { GameMetadata } from "./metadata";
import {
  formatStoryFootprint,
  mediaUrl,
  statusOf,
  type LibraryGame,
} from "./model";
import { LaunchSettingsModal, SaveBackupModal } from "./StarryFeaturesDialogs";
import { Modal } from "./StudioDialogs";
import { formatStoryTags } from "./tag-display";
import type { TouchGalClient } from "./touchgal";
import { parseTouchGalIntroduction } from "./touchgal-introduction";
import {
  ResourceLink,
  TouchGalMatchDialog,
  TouchGalResources,
} from "./TouchGalDialogs";

function LinkedParagraph({ text }: { text: string }) {
  const nodes: ReactNode[] = [];
  let from = 0;
  for (const match of text.matchAll(/https?:\/\/[^\s<>"'（）)]+/g)) {
    const at = match.index!;
    nodes.push(text.slice(from, at));
    const url = mediaUrl(match[0]);
    nodes.push(
      url && !new URL(url).username && !new URL(url).password ? (
        <ResourceLink key={at} href={url}>
          {match[0]}
        </ResourceLink>
      ) : (
        match[0]
      ),
    );
    from = at + match[0].length;
  }
  nodes.push(text.slice(from));
  return <>{nodes}</>;
}

function LinkedDescription({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n{2,}/)
        .filter(Boolean)
        .map((block, index) =>
          /^(游戏介绍|游戏简介|剧情简介|故事介绍|支持正版)$/.test(
            block.trim(),
          ) ? (
            <h3 key={index}>{block.trim()}</h3>
          ) : (
            <p key={index}>
              <LinkedParagraph text={block} />
            </p>
          ),
        )}
    </>
  );
}

export default function GamePage({
  game,
  back,
  favorite,
  complete,
  rename,
  saveCover,
  launch,
  launchPending,
  steamRunning = false,
  remove,
  metadataBusy,
  metadataMessage,
  metadataClient,
  applyMetadata,
  saveVideo,
  saveLaunch,
  saveSavePath,
  restoreSteam,
}: {
  game: LibraryGame;
  back: () => void;
  favorite: () => void;
  complete: (value: boolean) => void;
  rename: (title: string) => Promise<void>;
  saveCover: (coverPath: string | null) => Promise<void>;
  launch: () => void;
  launchPending: boolean;
  steamRunning?: boolean;
  remove: () => void;
  metadataBusy: boolean;
  metadataMessage: string;
  metadataClient: TouchGalClient;
  applyMetadata: (result: GameMetadata, replace: boolean) => Promise<void>;
  saveVideo: (value: string | null) => Promise<void>;
  saveLaunch: (exePath: string, launchArgs: string | null) => Promise<void>;
  saveSavePath: (savePath: string) => Promise<void>;
  restoreSteam: () => Promise<void>;
}) {
  const introduction = useMemo(
    () => parseTouchGalIntroduction(game.description),
    [game.description],
  );
  const videoUrl = game.videoOverride
    ? game.videoUrl
    : game.videoUrl || introduction.videoUrl;
  const screenshots = game.screenshots.length
    ? game.screenshots
    : introduction.screenshots;
  const displayTags = useMemo(() => formatStoryTags(game.tags), [game.tags]);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(game.title);
  const [error, setError] = useState("");
  const [failedCover, setFailedCover] = useState<string | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverError, setCoverError] = useState("");
  const [coverNotice, setCoverNotice] = useState("");
  const [coverOpen, setCoverOpen] = useState(false);
  const [matching, setMatching] = useState<"match" | "refresh" | null>(null);
  const [videoDraft, setVideoDraft] = useState(videoUrl || "");
  const [screenshotIndex, setScreenshotIndex] = useState<number | null>(null);
  const { appearance } = useLiquidGlassContext();
  const gesture = useStorySwipe<HTMLDivElement>(
    screenshotIndex !== null && screenshots.length > 1,
    appearance.reduceMotion,
    (step) =>
      setScreenshotIndex((i) =>
        i === null ? null : wrapIndex(i + step, screenshots.length),
      ),
    () => setScreenshotIndex(null),
  );
  const [choosingExecutable, setChoosingExecutable] = useState(false);
  const [saveBackupOpen, setSaveBackupOpen] = useState(false);
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoNotice, setVideoNotice] = useState("");
  const [videoFailed, setVideoFailed] = useState(false);
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoRetry, setVideoRetry] = useState(0);
  const [sessions, setSessions] = useState<PlaySession[]>([]);
  const [launchProfile, setLaunchProfile] =
    useState<EffectiveLaunchProfile | null>(null);
  const hero = useRef<HTMLElement>(null);
  const [compactLaunch, setCompactLaunch] = useState(false);

  useEffect(() => {
    const target = hero.current;
    if (!target) return;
    const observer = new IntersectionObserver(
      ([entry]) => setCompactLaunch(!entry.isIntersecting),
      {
        root: target.closest(".gg-main"),
        rootMargin: "-46px 0px 0px 0px",
        threshold: 0,
      },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [game.id]);

  useEffect(() => {
    if (!desktop) return;
    let active = true;
    void invoke<PlaySession[]>("play_sessions_list", {
      gameId: game.id,
      limit: 200,
    })
      .then((rows) => {
        if (active) setSessions(rows);
      })
      .catch(() => {});
    void launchProfileGet(game.id)
      .then((profile) => {
        if (active) setLaunchProfile(profile);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [game.id, game.playTimeSeconds, choosingExecutable]);

  useEffect(() => {
    if (screenshotIndex === null || screenshots.length <= 1) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setScreenshotIndex((index) =>
          index === null
            ? null
            : (index - 1 + screenshots.length) % screenshots.length,
        );
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setScreenshotIndex((index) =>
          index === null ? null : (index + 1) % screenshots.length,
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [screenshotIndex, screenshots.length]);

  const videoIsPage = videoUrl
    ? /(^|\.)(bilibili\.com|b23\.tv|youtube\.com|youtu\.be|vimeo\.com)$/.test(
        new URL(videoUrl).hostname,
      )
    : false;
  useEffect(() => {
    setVideoDraft(videoUrl || "");
    setVideoFailed(false);
    setVideoLoading(false);
    setVideoRetry(0);
  }, [videoUrl]);
  const coverInput = useRef<HTMLInputElement>(null);
  const src = coverSrc(game.customCoverPath || game.coverPath);
  const hasCover = Boolean(src && failedCover !== src);
  const status = statusOf(game);
  const ambientSrc = screenshots[0] || (hasCover ? src : undefined);
  useEffect(() => {
    setCoverOpen(false);
    setScreenshotIndex(null);
  }, [game.id, src]);

  const firstSessionAt = sessions.length
    ? sessions[sessions.length - 1]?.startedAt
    : null;
  const footprintText = formatStoryFootprint({
    createdAt: game.createdAt,
    lastPlayedAt: game.lastPlayedAt,
    firstSessionAt,
    status,
    playTimeSeconds: game.playTimeSeconds,
    sessionCount: sessions.length,
  });

  async function chooseCover() {
    setCoverError("");
    setCoverNotice("");
    setCoverBusy(true);
    try {
      if (desktop) {
        const { open } = await import("@tauri-apps/plugin-dialog");
        const selected = await open({
          title: "选择游戏封面",
          multiple: false,
          filters: [
            { name: "图片", extensions: ["png", "jpg", "jpeg", "webp"] },
          ],
        });
        if (typeof selected !== "string") return;
        const savedPath = await gameCoverImport(game.id, selected);
        await saveCover(savedPath);
      } else {
        setCoverBusy(false);
        coverInput.current?.click();
        return;
      }
      setFailedCover(null);
      setCoverNotice("自定义封面已保存，原封面仍保留。");
    } catch (cause) {
      setCoverError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setCoverBusy(false);
    }
  }

  async function saveBrowserCover(file: File) {
    if (!file.type.startsWith("image/")) {
      setCoverError("请选择图片文件。");
      return;
    }
    setCoverBusy(true);
    setCoverError("");
    setCoverNotice("");
    try {
      const imageUrl = await savePreviewCover(game.id, file);
      await saveCover(imageUrl);
      setFailedCover(null);
      setCoverNotice("自定义封面已保存，原封面仍保留。");
    } catch (cause) {
      setCoverError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setCoverBusy(false);
      if (coverInput.current) coverInput.current.value = "";
    }
  }

  async function restoreCover() {
    setCoverBusy(true);
    setCoverError("");
    setCoverNotice("");
    try {
      await saveCover(null);
      setFailedCover(null);
      setCoverNotice("已恢复资料中的原封面。");
    } catch {
      setCoverError("原封面未能恢复，请重试。");
    } finally {
      setCoverBusy(false);
    }
  }

  const activeScreenshot =
    screenshotIndex !== null ? screenshots[screenshotIndex] || null : null;

  return (
    <div className="gg-game-page">
      {ambientSrc && (
        <div
          className="gg-detail-ambient"
          style={{ backgroundImage: `url("${ambientSrc}")` }}
          aria-hidden="true"
        />
      )}
      <div
        className={`gg-game-navigation ${compactLaunch ? "has-compact" : ""}`}
        data-glass-host={compactLaunch ? "" : undefined}
      >
        {compactLaunch && <LiquidGlassSurface variant="bar" />}
        <button className="gg-back-button" data-glass-host="" onClick={back}>
          <LiquidGlassSurface variant="button" material="clear" pull={false} />
          <ArrowLeftIcon size={18} />
          返回游戏库
        </button>
        {compactLaunch && (
          <>
            <strong>{game.title}</strong>
            <GameLaunchButton
              game={game}
              launch={launch}
              pending={launchPending}
              steamRunning={steamRunning}
              compact
            />
          </>
        )}
      </div>
      <section ref={hero} className="gg-game-hero gg-glass" data-glass-host="">
        <LiquidGlassSurface variant="spotlight" />
        {screenshots[0] && (
          <img
            key={screenshots[0]}
            className="gg-detail-scene"
            src={screenshots[0]}
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
        )}
        <div className="gg-detail-poster">
          {hasCover ? (
            <button
              className="gg-cover-preview"
              type="button"
              aria-label={`放大 ${game.title} 封面`}
              title="点击放大封面"
              onClick={() => setCoverOpen(true)}
            >
              <img
                src={src}
                alt={game.title + "封面"}
                onError={() => {
                  setCoverOpen(false);
                  setFailedCover(src!);
                }}
              />
            </button>
          ) : (
            <div className="gg-game-art-empty">
              <ImageSquareIcon size={55} weight="light" />
              <span>封面待补充</span>
              <small>可自动补全或手动上传</small>
            </div>
          )}
          <div className="gg-cover-actions">
            <button
              className="gg-cover-edit"
              type="button"
              onClick={() => void chooseCover()}
              disabled={coverBusy}
            >
              <ImageSquareIcon size={15} />
              {coverBusy ? "保存中…" : "更换封面"}
            </button>
            {game.customCoverPath && (
              <button
                className="gg-cover-edit is-restore"
                type="button"
                onClick={() => void restoreCover()}
                disabled={coverBusy}
              >
                恢复原图
              </button>
            )}
          </div>
          {(coverError || coverNotice) && (
            <span
              className={"gg-cover-feedback" + (coverError ? " has-error" : "")}
              role={coverError ? "alert" : "status"}
            >
              {coverError || coverNotice}
            </span>
          )}
          <input
            ref={coverInput}
            className="gg-cover-input"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="选择自定义游戏封面"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void saveBrowserCover(file);
            }}
          />
        </div>
        <div className="gg-hero-copy">
          <div className="gg-hero-title">
            <h1>{game.title}</h1>
            <button
              className="gg-icon-button"
              aria-label="修改游戏名称"
              title="修改游戏名称"
              onClick={() => {
                setTitle(game.title);
                setEditing(true);
              }}
            >
              <PencilSimpleIcon size={19} />
            </button>
          </div>
          {game.originalTitle && (
            <p className="gg-original-title">{game.originalTitle}</p>
          )}
          <div className="gg-hero-badges">
            <span>
              {status === "completed"
                ? "已通关"
                : status === "playing"
                  ? "游玩中"
                  : "待开始"}
            </span>
            <span>{game.source === "steam" ? "Steam 游戏" : "本地游戏"}</span>
            {metadataBusy && <span>正在补全资料…</span>}
          </div>
          <div className="gg-hero-meta">
            <div>
              <span>开发商</span>
              <strong>{game.developer || "—"}</strong>
            </div>
            <div>
              <span>发行日期</span>
              <strong>{game.releaseDate || "—"}</strong>
            </div>
            <div>
              <span>游玩时长</span>
              <strong>{formatPlayTime(game.playTimeSeconds)}</strong>
            </div>
          </div>
          <div className="gg-story-footprint">
            <ClockCounterClockwiseIcon size={15} />
            <span>{footprintText}</span>
          </div>
          <div className="gg-hero-actions">
            <GameLaunchButton
              game={game}
              launch={launch}
              pending={launchPending}
              steamRunning={steamRunning}
              className="gg-hero-play"
            />
            <button
              className={
                "gg-button gg-secondary " + (game.favorite ? "is-favorite" : "")
              }
              data-glass-host=""
              aria-label={game.favorite ? "取消收藏当前游戏" : "收藏当前游戏"}
              onClick={favorite}
            >
              <LiquidGlassSurface variant="button" material="clear" />
              <HeartIcon
                size={18}
                weight={game.favorite ? "fill" : "regular"}
              />
              {game.favorite ? "已收藏" : "收藏"}
            </button>
            <button
              className={
                "gg-button gg-secondary " +
                (status === "completed" ? "is-completed" : "")
              }
              data-glass-host=""
              aria-pressed={status === "completed"}
              onClick={() => complete(status !== "completed")}
            >
              <LiquidGlassSurface variant="button" material="clear" />
              <CheckCircleIcon
                size={18}
                weight={status === "completed" ? "fill" : "regular"}
              />
              {status === "completed" ? "已通关" : "标记为已通关"}
            </button>
          </div>
          <div className="gg-executable-row">
            <p className="gg-launch-target" title={game.exePath || undefined}>
              启动程序：
              {game.source === "steam"
                ? "由 Steam 启动"
                : game.exePath?.split(/[\\/]/).pop() || "尚未选择 EXE"}
            </p>
            {launchProfile?.locale && game.source !== "steam" && (
              <span className="gg-launch-pill">日区转区</span>
            )}
            {launchProfile?.magpie && game.source !== "steam" && (
              <span className="gg-launch-pill">
                Magpie 超分
                {launchProfile.scalingMode
                  ? ` · ${launchProfile.scalingMode}`
                  : ""}
              </span>
            )}
            {game.launchArgs && (
              <span className="gg-launch-pill" title={game.launchArgs}>
                含启动参数
              </span>
            )}
            <button
              className="gg-text-button"
              aria-label="启动与辅助设置"
              onClick={() => setChoosingExecutable(true)}
            >
              <SlidersHorizontalIcon size={13} />
              启动与辅助
            </button>
            {desktop && (
              <button
                className="gg-text-button"
                aria-label="本地存档快照"
                onClick={() => setSaveBackupOpen(true)}
              >
                <ArchiveBoxIcon size={13} />
                存档备份
              </button>
            )}
          </div>
        </div>
      </section>
      <div className="gg-game-information">
        <section className="gg-story-panel gg-glass" data-glass-host="">
          <LiquidGlassSurface variant="card" />
          <header>
            <div>
              <span className="gg-section-kicker">THE STORY</span>
              <h2>关于这段故事</h2>
            </div>
            <div className="gg-story-actions">
              {game.touchgalId && (
                <button
                  className="gg-button gg-secondary"
                  data-glass-host=""
                  disabled={metadataBusy}
                  onClick={() => setMatching("refresh")}
                >
                  <LiquidGlassSurface
                    variant="button"
                    material="clear"
                    pull={false}
                  />
                  更新资料
                </button>
              )}
              <button
                className="gg-button gg-secondary"
                data-glass-host=""
                disabled={metadataBusy}
                onClick={() => setMatching("match")}
              >
                <LiquidGlassSurface
                  variant="button"
                  material="clear"
                  pull={false}
                />
                匹配资料
              </button>
            </div>
          </header>
          {metadataMessage && (
            <p className="gg-field-note" role="status">
              {metadataMessage}
            </p>
          )}
          {game.touchgalUrl && (
            <div className="gg-source-credit">
              <ResourceLink href={game.touchgalUrl}>
                资料来源 · TouchGal
              </ResourceLink>
              {game.communityRating !== null && (
                <span>
                  社区评分 {game.communityRating.toFixed(1)} / 10 ·{" "}
                  {game.communityRatingCount} 人
                </span>
              )}
            </div>
          )}
          {introduction.description ? (
            <div className="gg-description">
              <LinkedDescription text={introduction.description} />
            </div>
          ) : (
            <div className="gg-story-blank">
              <p>故事简介，暂时留白。</p>
              <span>填写正确名称可自动查询，也可点击“匹配资料”选择条目。</span>
            </div>
          )}
          {screenshots.length > 0 && (
            <div className="gg-story-screenshots">
              <h3>
                游戏截图
                <span>共 {screenshots.length} 张</span>
              </h3>
              <div
                className={`gg-screenshot-grid ${screenshots.length >= 3 ? "has-featured" : ""}`}
              >
                {screenshots.map((url, index) => (
                  <button
                    key={url}
                    className={
                      index === 0 && screenshots.length >= 3
                        ? "is-featured"
                        : ""
                    }
                    aria-label={`放大 ${game.title} 游戏截图 ${index + 1}`}
                    onClick={() => setScreenshotIndex(index)}
                  >
                    <img
                      src={url}
                      alt={`${game.title} 游戏截图 ${index + 1}`}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="gg-tags-section">
            <h3>
              <TagIcon size={17} />
              故事标签
            </h3>
            <div className="gg-tags">
              {displayTags.length > 0 ? (
                displayTags.map((tag) => (
                  <span
                    key={tag.key}
                    data-kind={tag.kind}
                    title={
                      tag.raw !== tag.label ? `原标签：${tag.raw}` : undefined
                    }
                  >
                    {tag.label}
                  </span>
                ))
              ) : (
                <span className="gg-tags-empty">暂无故事标签</span>
              )}
            </div>
          </div>
        </section>
        <section className="gg-film-panel gg-glass" data-glass-host="">
          <LiquidGlassSurface variant="card" />
          <header>
            <span className="gg-section-kicker">A GLIMPSE OF THE WORLD</span>
            <h2>
              宣传影片<span>PV / OP</span>
            </h2>
          </header>
          {videoUrl && !videoIsPage && !videoFailed ? (
            <div className="gg-video-player">
              <video
                key={videoUrl + videoRetry}
                src={videoUrl}
                controls
                preload="none"
                poster={screenshots[0] || (hasCover ? src : undefined)}
                aria-label={game.title + "宣传影片"}
                onPlay={() => setVideoLoading(true)}
                onWaiting={() => setVideoLoading(true)}
                onCanPlay={() => setVideoLoading(false)}
                onPlaying={() => setVideoLoading(false)}
                onPause={() => setVideoLoading(false)}
                onError={() => {
                  setVideoLoading(false);
                  setVideoFailed(true);
                  setVideoNotice(
                    "此链接无法直接播放，可在浏览器中查看或更换链接。",
                  );
                }}
              />
              {videoLoading && (
                <div className="gg-video-loading" role="status">
                  正在加载影片…
                </div>
              )}
            </div>
          ) : (
            <div className="gg-film-blank">
              <PlayIcon size={36} weight="light" />
              <span>
                {videoFailed
                  ? "影片暂时无法播放"
                  : videoIsPage
                    ? "宣传影片已关联"
                    : "暂无宣传影片"}
              </span>
              <small>
                {videoFailed
                  ? "可重新加载，或在浏览器中播放。"
                  : videoIsPage
                    ? "点击下方链接前往视频页面播放"
                    : "添加官方 PV / OP 链接，收藏故事的声音与画面"}
              </small>
              {videoFailed && (
                <button
                  className="gg-button gg-secondary"
                  data-glass-host=""
                  onClick={() => {
                    setVideoFailed(false);
                    setVideoRetry((value) => value + 1);
                    setVideoNotice("");
                  }}
                >
                  <LiquidGlassSurface
                    variant="button"
                    material="clear"
                    pull={false}
                  />
                  重新加载
                </button>
              )}
            </div>
          )}
          {videoUrl && (
            <div className="gg-source-credit">
              <ResourceLink href={videoUrl}>在浏览器中播放</ResourceLink>
            </div>
          )}
          <details className="gg-video-edit" open={!videoUrl}>
            <summary>管理宣传影片链接</summary>
            <form
              className="gg-video-form"
              onSubmit={(event) => {
                event.preventDefault();
                const url = videoDraft.trim() ? mediaUrl(videoDraft) : null;
                if (
                  videoDraft.trim() &&
                  (!url ||
                    new URL(url).protocol !== "https:" ||
                    new URL(url).username ||
                    new URL(url).password)
                ) {
                  setVideoNotice("请填写有效且不含账号密码的 HTTPS 视频链接。");
                  return;
                }
                setVideoBusy(true);
                setVideoNotice("");
                void saveVideo(url)
                  .then(() => {
                    setVideoFailed(false);
                    setVideoNotice(
                      url ? "宣传影片链接已保存。" : "宣传影片链接已移除。",
                    );
                  })
                  .catch(() => setVideoNotice("链接保存失败，请重试。"))
                  .finally(() => setVideoBusy(false));
              }}
            >
              <label className="gg-field">
                PV / OP 链接
                <input
                  type="url"
                  value={videoDraft}
                  placeholder="https://…（MP4 / WebM 或视频页面）"
                  onChange={(event) => setVideoDraft(event.target.value)}
                />
              </label>
              <button
                className="gg-button gg-secondary"
                data-glass-host=""
                disabled={videoBusy}
              >
                <LiquidGlassSurface
                  variant="button"
                  material="clear"
                  pull={false}
                />
                保存影片链接
              </button>
            </form>
            {videoNotice && (
              <p className="gg-field-note" role="status">
                {videoNotice}
              </p>
            )}
            <p className="gg-field-note">
              自动识别条目简介中的 PV /
              OP，也可手动添加或修改。清空链接并保存可隐藏影片。
            </p>
            <div className="gg-source-credit">
              <ResourceLink
                href={
                  "https://search.bilibili.com/all?keyword=" +
                  encodeURIComponent(game.title + " 官方 PV OP")
                }
              >
                查找宣传影片
              </ResourceLink>
            </div>
          </details>
          <div className="gg-game-path">
            <span>游戏位置</span>
            <p title={game.installPath}>{game.installPath}</p>
          </div>
          <button className="gg-remove-link" onClick={remove}>
            <TrashIcon size={13} />
            移出游戏库
          </button>
        </section>
      </div>
      {coverOpen && hasCover && (
        <Modal
          title="游戏封面"
          subtitle={game.title}
          close={() => setCoverOpen(false)}
          wide
        >
          <img
            className="gg-screenshot-full gg-cover-full"
            src={src}
            alt={game.title + "封面"}
            onClick={() => setCoverOpen(false)}
          />
        </Modal>
      )}
      {activeScreenshot && screenshotIndex !== null && (
        <Modal
          title="游戏截图"
          subtitle={`${game.title} · 第 ${screenshotIndex + 1} / ${screenshots.length} 张${screenshots.length > 1 ? "（左右滑动或按 ← / → 翻页）" : ""}`}
          close={() => setScreenshotIndex(null)}
          wide
        >
          <div className="gg-lightbox">
            <div {...gesture} className="gg-lightbox-stage">
              <img
                draggable={false}
                className="gg-screenshot-full"
                src={activeScreenshot}
                alt={`${game.title} 游戏截图 ${screenshotIndex + 1}`}
                onClick={
                  screenshots.length === 1
                    ? () => setScreenshotIndex(null)
                    : undefined
                }
              />
            </div>
            {screenshots.length > 1 && (
              <div className="gg-lightbox-controls">
                <button
                  type="button"
                  className="gg-button gg-secondary"
                  data-glass-host=""
                  onClick={() =>
                    setScreenshotIndex(
                      (screenshotIndex - 1 + screenshots.length) %
                        screenshots.length,
                    )
                  }
                >
                  <LiquidGlassSurface
                    variant="button"
                    material="clear"
                    pull={false}
                  />
                  <CaretLeftIcon size={16} />
                  上一张
                </button>
                <span>
                  {screenshotIndex + 1} / {screenshots.length}
                </span>
                <button
                  type="button"
                  className="gg-button gg-secondary"
                  data-glass-host=""
                  onClick={() =>
                    setScreenshotIndex(
                      (screenshotIndex + 1) % screenshots.length,
                    )
                  }
                >
                  <LiquidGlassSurface
                    variant="button"
                    material="clear"
                    pull={false}
                  />
                  下一张
                  <CaretRightIcon size={16} />
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}
      <TouchGalResources url={game.touchgalUrl} />
      {matching && (
        <TouchGalMatchDialog
          title={game.title}
          client={metadataClient}
          close={() => setMatching(null)}
          apply={applyMetadata}
          initialId={
            matching === "refresh" ? (game.touchgalId ?? undefined) : undefined
          }
        />
      )}
      {choosingExecutable && (
        <LaunchSettingsModal
          game={game}
          close={() => setChoosingExecutable(false)}
          saveLaunch={saveLaunch}
          restoreSteam={restoreSteam}
        />
      )}
      {saveBackupOpen && desktop && (
        <SaveBackupModal
          game={game}
          close={() => setSaveBackupOpen(false)}
          saveSavePath={saveSavePath}
        />
      )}
      {editing && (
        <Modal
          title="修改游戏名称"
          subtitle="正确的作品名，有助于自动匹配封面与简介。"
          close={() => setEditing(false)}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!title.trim()) return;
              void rename(title.trim())
                .then(() => setEditing(false))
                .catch(() => setError("名称未能保存，请重试。"));
            }}
          >
            <label className="gg-field">
              游戏名称
              <input
                autoFocus
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={250}
                required
              />
            </label>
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
                onClick={() => setEditing(false)}
              >
                <LiquidGlassSurface
                  variant="button"
                  material="clear"
                  pull={false}
                />
                取消
              </button>
              <button className="gg-button gg-primary" data-glass-host="">
                <LiquidGlassSurface
                  variant="button"
                  material="tinted"
                  pull={false}
                />
                保存名称
                <CheckIcon size={16} />
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
