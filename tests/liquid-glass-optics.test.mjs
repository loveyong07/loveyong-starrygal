import { test } from "node:test";
import assert from "node:assert/strict";
import {
  resolveGlassParams,
  resolvePaletteAccent,
} from "../src/lib/liquid-glass/optics.ts";

const ALL_VARIANTS = [
  "sidebar",
  "topbar",
  "card",
  "spotlight",
  "dialog",
  "input",
  "button",
  "bar",
  "toast",
];

test("palette accents resolve deterministically for all palettes and themes", () => {
  assert.equal(resolvePaletteAccent("blue", "light"), "#4262ce");
  assert.equal(resolvePaletteAccent("blue", "dark"), "#78a9ea");
  assert.equal(resolvePaletteAccent("lilac", "light"), "#7750b9");
  assert.equal(resolvePaletteAccent("lilac", "dark"), "#b49be8");
  assert.equal(resolvePaletteAccent("rose", "light"), "#b13970");
  assert.equal(resolvePaletteAccent("rose", "dark"), "#e19ab8");
});

test("resolveGlassParams scales opacity and blur smoothly across variants and bounds extremes", () => {
  for (const variant of ALL_VARIANTS) {
    const clear = resolveGlassParams(
      variant,
      { opacity: 0, blur: 0, palette: "blue", reduceMotion: false },
      "light",
    );
    const heavy = resolveGlassParams(
      variant,
      { opacity: 100, blur: 24, palette: "rose", reduceMotion: false },
      "dark",
    );

    assert.ok(clear.tint >= 0 && clear.tint <= 1, `${variant} clear tint bounded`);
    assert.ok(heavy.tint >= clear.tint && heavy.tint <= 1, `${variant} heavy tint >= clear`);
    assert.ok(clear.blur >= 0 && clear.blur <= 24, `${variant} clear blur bounded`);
    assert.ok(heavy.blur >= clear.blur && heavy.blur <= 24, `${variant} heavy blur >= clear`);
    assert.ok(heavy.optics.dark, `${variant} includes dark theme optics`);
    assert.ok(
      typeof heavy.optics.dark?.tint === "number" &&
        heavy.optics.dark.tint >= 0 &&
        heavy.optics.dark.tint <= 1,
      `${variant} dark tint bounded`,
    );
  }
});

test("reduceMotion disables interactive swell, pull, and cursor-tracking lights", () => {
  for (const variant of ALL_VARIANTS) {
    const still = resolveGlassParams(
      variant,
      { opacity: 38, blur: 6, palette: "lilac", reduceMotion: true },
      "light",
    );
    assert.equal(still.swell, false, `${variant} swell disabled under reduceMotion`);
    assert.equal(still.pull, false, `${variant} pull disabled under reduceMotion`);
    assert.equal(
      still.optics.cursorLight,
      false,
      `${variant} cursorLight disabled under reduceMotion`,
    );
  }

  const interactiveButton = resolveGlassParams(
    "button",
    { opacity: 38, blur: 6, palette: "blue", reduceMotion: false },
    "light",
  );
  assert.equal(interactiveButton.swell, true);
  assert.equal(interactiveButton.pull, true);
  assert.equal(interactiveButton.optics.cursorLight, true);
});


test("persistent shell uses restrained optics so adjacent posters do not bleed through the edge", () => {
  for (const theme of ["light", "dark"]) {
    for (const variant of ["sidebar", "topbar"]) {
      const { optics } = resolveGlassParams(
        variant,
        { opacity: 38, blur: 6, palette: "blue", reduceMotion: false },
        theme,
      );
      assert.equal(optics.bendMode, "bezel");
      assert.ok(optics.refraction > 0 && optics.refraction < 1);
      assert.ok(optics.mirror < 0.3);
      assert.equal(optics.cursorLight, false);
    }
  }
});
