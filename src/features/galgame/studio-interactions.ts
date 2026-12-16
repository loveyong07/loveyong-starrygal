import type { LibraryGame } from "./model.ts";

export type Step = -1 | 0 | 1;
export type RecentStamp = Pick<
  LibraryGame,
  "id" | "createdAt" | "lastPlayedAt" | "visitedAt"
>;

function time(value: string | null | undefined): number {
  if (!value) return 0;
  const stamp = Date.parse(value);
  return Number.isFinite(stamp) ? stamp : 0;
}

export function latestVisit(game: RecentStamp): number {
  return Math.max(time(game.visitedAt), time(game.lastPlayedAt));
}

/** Most recent actual opens, with an independent sort that never mutates the library. */
export function recentOpened<T extends RecentStamp>(games: readonly T[]): T[] {
  return games
    .map((game) => ({
      game,
      visited: latestVisit(game),
      added: time(game.createdAt),
    }))
    .filter((entry) => entry.visited > 0)
    .sort(
      (a, b) =>
        b.visited - a.visited || b.added - a.added || b.game.id - a.game.id,
    )
    .slice(0, 3)
    .map((entry) => entry.game);
}

export function wrapIndex(index: number, count: number): number {
  return count > 0 ? ((index % count) + count) % count : 0;
}

/** A short deliberate flick counts; a diagonal scroll or a tap never does. */
export function swipeStep(
  dx: number,
  dy: number,
  elapsed: number,
  width: number,
): Step {
  if (!Number.isFinite(dx + dy + elapsed + width) || width <= 0 || elapsed < 0)
    return 0;
  const distance = Math.abs(dx);
  if (distance < 22 || distance < Math.abs(dy) * 1.35) return 0;
  const threshold = Math.max(38, Math.min(90, width * 0.12));
  if (distance < threshold && distance / Math.max(16, elapsed) < 0.42) return 0;
  return dx < 0 ? 1 : -1;
}

export type WheelStroke = { at: number; distance: number; consumed: boolean };

/** One physical horizontal gesture should never page through the whole gallery.
 * Shift + conventional wheel works too. Native vertical scrolling and zoom win. */
export function wheelStep(
  previous: WheelStroke | null,
  event: Pick<
    WheelEvent,
    | "deltaX"
    | "deltaY"
    | "deltaMode"
    | "timeStamp"
    | "shiftKey"
    | "ctrlKey"
    | "metaKey"
  >,
): { stroke: WheelStroke | null; step: Step } {
  const { deltaX, deltaY, shiftKey, timeStamp } = event;
  const horizontal =
    shiftKey && Math.abs(deltaY) > Math.abs(deltaX) ? deltaY : deltaX;
  if (
    event.ctrlKey ||
    event.metaKey ||
    Math.abs(horizontal) < 0.01 ||
    (!shiftKey && Math.abs(deltaX) < 1.35 * Math.abs(deltaY))
  )
    return { stroke: null, step: 0 };
  const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 360 : 1;
  const fresh =
    !previous || timeStamp - previous.at > 160 || timeStamp < previous.at;
  const carried =
    !fresh && previous.distance * horizontal > 0 ? previous.distance : 0;
  const distance = carried + horizontal * scale;
  const locked = !fresh && previous.consumed;
  const step: Step =
    locked || Math.abs(distance) < 42 ? 0 : distance > 0 ? 1 : -1;
  return {
    stroke: { at: timeStamp, distance, consumed: locked || step !== 0 },
    step,
  };
}

export function targetIndex(
  key: string,
  index: number,
  count: number,
  vertical = false,
): number | null {
  if (count < 2) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === (vertical ? "ArrowUp" : "ArrowLeft"))
    return wrapIndex(index - 1, count);
  if (key === (vertical ? "ArrowDown" : "ArrowRight"))
    return wrapIndex(index + 1, count);
  return null;
}
