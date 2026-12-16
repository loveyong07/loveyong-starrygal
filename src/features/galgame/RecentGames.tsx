import { useMemo } from "react";
import { ClockCounterClockwiseIcon } from "@phosphor-icons/react";
import type { LibraryGame } from "./model";
import { latestVisit, recentOpened } from "./studio-interactions";
import GameArtwork from "./GameArtwork";
import GameLaunchButton from "./GameLaunchButton";
import { LiquidGlassSurface } from "./liquid-glass/LiquidGlassSurface";

const quietRim = {
  bendMode: "bezel" as const,
  refraction: 0.27,
  bendDepth: 0.34,
  dispersion: 0.015,
  rim: 0.37,
  rimShine: 0.28,
  reflection: 0.16,
  caustic: 0.07,
  shadow: 0.14,
  borderAlpha: 0.48,
  outlineColor: "#536786",
  outlineAlpha: 0.09,
  outlineWidth: 0.7,
  frostEdge: 0.56,
  bevel: 0.42,
};

export default function RecentGames({
  games,
  steamLaunching,
  steamRunning,
  openGame,
  launch,
}: {
  games: LibraryGame[];
  steamLaunching: number[];
  steamRunning: number[];
  openGame: (game: LibraryGame) => void;
  launch: (game: LibraryGame) => void;
}) {
  const recent = useMemo(() => recentOpened(games), [games]);
  if (!recent.length) return null;

  return (
    <section className="gg-recent-section" aria-labelledby="gg-recent-title">
      <header className="gg-recent-heading">
        <h2 id="gg-recent-title">
          <ClockCounterClockwiseIcon size={19} aria-hidden="true" />
          最近打开
        </h2>
        <p>熟悉的故事，一键出发</p>
      </header>
      <div className="gg-recent-track">
        {recent.map((game) => {
          const date = new Date(latestVisit(game));
          return (
            <article
              className="gg-recent-tile"
              data-glass-host=""
              key={game.id}
            >
              <LiquidGlassSurface variant="card" optics={quietRim} />
              <button
                type="button"
                className="gg-recent-open"
                aria-label={`查看最近打开的 ${game.title}`}
                onClick={() => openGame(game)}
              >
                <GameArtwork game={game} />
              </button>
              <div className="gg-recent-tile-copy">
                <button
                  type="button"
                  className="gg-recent-name"
                  title={game.title}
                  onClick={() => openGame(game)}
                >
                  {game.title}
                </button>
                <time dateTime={date.toISOString()}>
                  {date.getMonth() + 1} 月 {date.getDate()} 日打开
                </time>
                <GameLaunchButton
                  game={game}
                  launch={() => launch(game)}
                  pending={steamLaunching.includes(game.id)}
                  steamRunning={steamRunning.includes(game.id)}
                  compact
                  glass={false}
                />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
