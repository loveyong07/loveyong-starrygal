import assert from "node:assert/strict";
import { test } from "node:test";
import {
  latestVisit,
  recentOpened,
  targetIndex,
  swipeStep,
  wheelStep,
  wrapIndex,
} from "../src/features/galgame/studio-interactions.ts";

const stamp = (id, visitedAt = null, lastPlayedAt = null) => ({
  id,
  createdAt: "2026-01-0" + id + "T05:00:00Z",
  visitedAt,
  lastPlayedAt,
});

test("recent tiles use the actual latest visit across offsets, omits unplayed and leaves the saved order alone", () => {
  const games = [
    stamp(1, "2026-01-02T14:00:00+09:00"),
    stamp(2, "bad"),
    stamp(3, "2026-01-02T04:00:00Z", "2026-01-02T06:00:00Z"),
  ];
  assert.equal(latestVisit(games[1]), 0);
  assert.deepEqual(
    recentOpened(games).map((x) => x.id),
    [3, 1],
  );
  assert.deepEqual(
    games.map((x) => x.id),
    [1, 2, 3],
  );
});

test("the strip is empty for a new library and shows at most three real visits", () => {
  const games = Array.from({ length: 9 }, (_, i) =>
    stamp(i + 1, i < 6 ? `2026-02-0${i + 1}T10:00:00Z` : null),
  );
  assert.deepEqual(
    recentOpened(games).map((x) => x.id),
    [6, 5, 4],
  );
  assert.deepEqual(recentOpened(games.slice(6)), []);
  assert.deepEqual(recentOpened([games[1]]), [games[1]]);
  assert.deepEqual(recentOpened([]), []);
});

test("swipes accept short flicks and long drags, not taps, diagonals or invalid coordinates", () => {
  assert.equal(swipeStep(-35, 3, 55, 800), 1);
  assert.equal(swipeStep(94, 14, 900, 900), -1);
  assert.equal(swipeStep(40, 37, 50, 900), 0);
  assert.equal(swipeStep(4, 0, 1, 500), 0);
  assert.equal(swipeStep(35, 0, 600, 800), 0);
  assert.equal(swipeStep(NaN, 0, 50, 0), 0);
});

test("horizontal wheel tracks consume one page per gesture without taking vertical scroll or pinch", () => {
  const event = {
    deltaX: 24,
    deltaY: 5,
    deltaMode: 0,
    timeStamp: 30,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
  };
  const one = wheelStep(null, event);
  assert.equal(one.step, 0);
  const two = wheelStep(one.stroke, { ...event, timeStamp: 50 });
  assert.equal(two.step, 1);
  const three = wheelStep(two.stroke, { ...event, timeStamp: 80, deltaX: 86 });
  assert.equal(three.step, 0);
  assert.equal(
    wheelStep(three.stroke, { ...event, timeStamp: 340, deltaX: -58 }).step,
    -1,
  );
  assert.equal(
    wheelStep(null, { ...event, ctrlKey: true, deltaX: 180 }).stroke,
    null,
  );
  assert.equal(
    wheelStep(null, { ...event, deltaX: 1, deltaY: 60 }).stroke,
    null,
  );
  assert.equal(
    wheelStep(null, {
      ...event,
      deltaX: 0,
      shiftKey: true,
      deltaMode: 1,
      deltaY: 3,
    }).step,
    1,
  );
});

test("galleries and lens groups use axis-specific keys and wrap at both ends", () => {
  assert.equal(wrapIndex(2, 0), 0);
  assert.equal(targetIndex("ArrowLeft", 0, 3), 2);
  assert.equal(targetIndex("ArrowRight", 2, 3), 0);
  assert.equal(targetIndex("Home", 1, 3), 0);
  assert.equal(targetIndex("End", 1, 3), 2);
  assert.equal(targetIndex("ArrowDown", 1, 3), null);
  assert.equal(targetIndex("ArrowDown", 1, 3, true), 2);
  assert.equal(targetIndex("ArrowLeft", 0, 1), null);
});
