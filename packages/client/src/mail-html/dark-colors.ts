import { contrastOf, luminanceOf } from './color-tone';
import type { Rgba } from './css-color';
import { fromHsla, type Hsla, toHsla } from './hsl-color';

export type Backdrop = Rgba | 'own';

export type SurfaceMap = (color: Rgba) => Rgba | null;

const LIGHT_SURFACE = 0.3;
const PANEL_SURFACE = 0.05;
const BLANK_ALPHA = 0.05;
const NEUTRAL_SATURATION = 0.25;
const SURFACE_SPREAD = 0.45;
const SURFACE_SATURATION = 0.55;
const LINE_LIFT = 0.12;
const READABLE = 4.5;
const LIGHT_TEXT = 0.9;
const STEPS = 50;

const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };
const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 };

const isLighterThan = (color: Rgba, threshold: number): boolean =>
  color.a > BLANK_ALPHA && luminanceOf(color) > threshold;

const darkened = (color: Rgba, surface: Rgba, lift: number): Rgba => {
  const own = toHsla(color);
  const base = toHsla(surface);
  const l = Math.min(own.l, base.l + (1 - own.l) * SURFACE_SPREAD + lift);
  if (own.s < NEUTRAL_SATURATION) {
    return fromHsla({ h: base.h, s: base.s, l, a: color.a });
  }
  return fromHsla({ h: own.h, s: Math.min(own.s, SURFACE_SATURATION), l, a: color.a });
};

export const isPanelSurface = (color: Rgba): boolean =>
  color.a >= 1 && luminanceOf(color) <= PANEL_SURFACE;

export const darkSurface = (color: Rgba, surface: Rgba, paired: boolean): Rgba | null => {
  if (color.a <= BLANK_ALPHA || paired) {
    return isLighterThan(color, LIGHT_SURFACE) ? darkened(color, surface, 0) : color;
  }
  return isLighterThan(color, LIGHT_SURFACE) ? darkened(color, surface, 0) : null;
};

export const sheetSurface =
  (panel: Rgba): SurfaceMap =>
  (color) => {
    if (color.a === 0) {
      return color;
    }
    return color.a >= 1 && luminanceOf(color) > LIGHT_SURFACE ? panel : null;
  };

export const isPanelColor = (color: Rgba, panel: Rgba): boolean =>
  color.a >= 1 &&
  Math.max(Math.abs(color.r - panel.r), Math.abs(color.g - panel.g), Math.abs(color.b - panel.b)) <=
    1;

export const darkLine = (color: Rgba, surface: Rgba): Rgba =>
  isLighterThan(color, LIGHT_SURFACE) ? darkened(color, surface, LINE_LIFT) : color;

const over = (color: Rgba, under: Rgba): Rgba => ({
  r: color.r * color.a + under.r * (1 - color.a),
  g: color.g * color.a + under.g * (1 - color.a),
  b: color.b * color.a + under.b * (1 - color.a),
  a: 1,
});

const readableFrom = (start: Hsla, lighter: boolean, backdrop: Rgba): Rgba => {
  const step = (lighter ? 1 - start.l : start.l) / STEPS;
  for (let index = 0; index <= STEPS; index += 1) {
    const candidate = fromHsla({ ...start, l: start.l + (lighter ? step : -step) * index });
    if (contrastOf(candidate, backdrop) >= READABLE) {
      return candidate;
    }
  }
  return lighter ? WHITE : BLACK;
};

export const darkText = (color: Rgba, backdrop: Backdrop): Rgba => {
  if (
    backdrop === 'own' ||
    color.a === 0 ||
    contrastOf(over(color, backdrop), backdrop) >= READABLE
  ) {
    return color;
  }
  const lighter = contrastOf(WHITE, backdrop) >= contrastOf(BLACK, backdrop);
  const own = toHsla(over(color, WHITE));
  const l = lighter ? Math.min(LIGHT_TEXT, Math.max(own.l, 1 - own.l)) : Math.min(own.l, 1 - own.l);
  return readableFrom({ ...own, l, a: 1 }, lighter, backdrop);
};
