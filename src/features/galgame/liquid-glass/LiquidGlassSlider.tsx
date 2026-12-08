import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { useLiquidGlassContext } from "./LiquidGlassContext";
import { useLiquidGlassCore, type LiquidGlassCore } from "./loader";

const TRACK = 32;
const LENS = { w: 245, h: 120 };
const REST = { w: 132, h: 68 };
const PRESS_LEAD = 22;
const MARGIN = { x: 80, top: 80, bottom: 220 };
const TRACK_HEIGHT_PX = 10;

function LiquidGlassSliderCanvas({
  core,
  id,
  value,
  min,
  max,
  step,
  suffix,
  noteId,
  color,
  theme,
  onChange,
}: {
  core: LiquidGlassCore;
  id: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  noteId?: string;
  color: string;
  theme: "light" | "dark";
  onChange: (value: number) => void;
}) {
  const {
    useGlassCanvas,
    drawTrack,
    PRESS,
    pressedLens,
    saturate,
    sliderOptics,
    stepControlSpring,
  } = core;

  const trackRef = useRef<HTMLDivElement>(null);
  const [areaW, setAreaW] = useState(260);

  useLayoutEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setAreaW(next);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const unit = TRACK_HEIGHT_PX / TRACK;
  const length = Math.max(areaW / unit, 1);
  const areaH = REST.h * unit + 8;
  const fraction = max > min ? saturate((value - min) / (max - min)) : 0;

  const fractionRef = useRef(fraction);
  const areaWRef = useRef(areaW);
  const lengthRef = useRef(length);
  const colorRef = useRef(color);
  const themeRef = useRef(theme);
  fractionRef.current = fraction;
  areaWRef.current = areaW;
  lengthRef.current = length;
  colorRef.current = color;
  themeRef.current = theme;

  const sim = useRef({
    value: { x: fraction, v: 0 },
    press: { x: 0, v: 0 },
    stretch: 0,
    pressed: false,
  });
  const drag = useRef<{
    id: number;
    startX: number;
    startFraction: number;
    before: number;
    moved: boolean;
  } | null>(null);

  const optics = {
    ...sliderOptics,
    refraction: 37,
    dispersion: 0.14,
    rimIntensity: 0.6,
    magnification: 0,
  };

  const glassCenter = () => {
    const s = sim.current;
    const lens = pressedLens(s.press.x, REST, LENS, 1, optics);
    const pc = saturate(s.press.x);
    const inset = lens.hx * (1 - 0.44 * pc);
    return {
      lens,
      x: Math.min(
        lengthRef.current - inset,
        Math.max(inset, s.value.x * lengthRef.current - PRESS_LEAD * pc),
      ),
    };
  };

  const { canvasRef, invalidate } = useGlassCanvas({
    width: areaW + MARGIN.x * 2 * unit,
    height: (MARGIN.top + MARGIN.bottom) * unit,
    unit,
    cursorLight: true,
    step(dt, reduced) {
      const s = sim.current;
      const pressTarget = s.pressed ? 1 : 0;
      if (reduced) {
        s.value = { x: fractionRef.current, v: 0 };
        s.press = { x: pressTarget, v: 0 };
        s.stretch = 0;
        return false;
      }
      const moving = stepControlSpring(
        s.value,
        fractionRef.current,
        30,
        1,
        dt,
      );
      const speed = s.value.v * lengthRef.current;
      const stretch = Math.max(-0.04, Math.min(0.04, speed * 3e-5 * 3));
      s.stretch += (stretch - s.stretch) * Math.min(1, dt * 18);
      const pressing = stepControlSpring(
        s.press,
        pressTarget,
        PRESS.omega,
        PRESS.zeta,
        dt,
      );
      return moving || pressing || Math.abs(s.stretch) > 1e-4;
    },
    draw(bg, _fg, tokens) {
      const s = sim.current;
      drawTrack(bg, {
        x: MARGIN.x * unit,
        y: MARGIN.top * unit,
        length: areaWRef.current,
        height: TRACK * unit,
        fillEnd: (MARGIN.x + s.value.x * lengthRef.current) * unit,
        track: themeRef.current === "dark" ? "#353b4a" : "#c7d3e2",
        accent: colorRef.current || tokens.accent,
      });
      const { lens, x } = glassCenter();
      return {
        ...lens,
        x: MARGIN.x + x,
        y: MARGIN.top,
        stretchX: 1 + Math.abs(s.stretch),
        stretchY: 1 - Math.abs(s.stretch) * 0.45,
        shiftX: s.stretch * -60,
        frostCenter: themeRef.current === "dark" ? "#f4f7fd" : "#ffffff",
        frostEdge: themeRef.current === "dark" ? "#d9e1f0" : "#e9ebef",
      };
    },
  });

  useEffect(() => {
    invalidate();
  }, [value, areaW, color, theme, invalidate]);

  const setFraction = (f: number) => {
    const raw = min + saturate(f) * (max - min);
    onChange(Math.min(max, Math.max(min, Math.round(raw / step) * step)));
  };

  const localX = (e: PointerEvent<HTMLDivElement>) =>
    e.clientX - e.currentTarget.getBoundingClientRect().left;

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    sim.current.pressed = true;
    const x = localX(e);
    const { lens, x: gx } = glassCenter();
    let start = fraction;
    if (Math.abs(x / unit - gx) > lens.hx + 8) {
      start = x / Math.max(areaW, 1);
      setFraction(start);
    }
    drag.current = {
      id: e.pointerId,
      startX: x,
      startFraction: start,
      before: value,
      moved: false,
    };
    invalidate();
    e.preventDefault();
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = localX(e) - d.startX;
    if (Math.abs(dx) > 3) d.moved = true;
    setFraction(d.startFraction + dx / Math.max(areaW, 1));
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d && e.pointerId !== d.id) return;
    if (d && e.type === "pointercancel" && !d.moved) onChange(d.before);
    drag.current = null;
    sim.current.pressed = false;
    invalidate();
  };

  return (
    <div
      ref={trackRef}
      className="gg-liquid-slider-track"
      style={{ height: `${areaH}px` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="gg-liquid-slider-canvas"
        style={{
          left: `${-MARGIN.x * unit}px`,
          top: `${areaH / 2 - MARGIN.top * unit}px`,
          width: `${areaW + MARGIN.x * 2 * unit}px`,
          height: `${(MARGIN.top + MARGIN.bottom) * unit}px`,
        }}
      />
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={`${value}${suffix}`}
        aria-describedby={noteId}
        className="gg-liquid-slider-input"
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

export function LiquidGlassSlider({
  id,
  title,
  value,
  min = 0,
  max = 100,
  step = 1,
  suffix = "%",
  note,
  onChange,
}: {
  id: string;
  title: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  note?: string;
  onChange: (value: number) => void;
}) {
  const core = useLiquidGlassCore();
  const { accentColor, theme } = useLiquidGlassContext();
  const noteId = note ? `${id}-note` : undefined;

  return (
    <div className="gg-appearance-range gg-liquid-slider">
      <label className="gg-range-label" htmlFor={id}>
        {title}
        <output htmlFor={id}>
          {value}
          {suffix}
        </output>
      </label>
      {core ? (
        <LiquidGlassSliderCanvas
          core={core}
          id={id}
          value={value}
          min={min}
          max={max}
          step={step}
          suffix={suffix}
          noteId={noteId}
          color={accentColor}
          theme={theme}
          onChange={onChange}
        />
      ) : (
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-valuetext={`${value}${suffix}`}
          style={{
            background: `linear-gradient(to right, var(--gg-primary) ${(value / max) * 100}%, rgba(var(--gg-primary-rgb), .16) ${(value / max) * 100}%)`,
          }}
          aria-describedby={noteId}
        />
      )}
      {note && <p id={noteId}>{note}</p>}
    </div>
  );
}
