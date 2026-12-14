import { asciiLower, cssTrim } from './css-chars';

export interface Rgba {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB = /^rgba?\((.*)\)$/i;
const NUMBER = /^-?(?:\d+(?:\.\d*)?|\.\d+)%?$/;

const NAMED: ReadonlyMap<string, string> = new Map(
  Object.entries({
    transparent: '#0000',
    black: '#000',
    white: '#fff',
    gray: '#808080',
    grey: '#808080',
    silver: '#c0c0c0',
    dimgray: '#696969',
    dimgrey: '#696969',
    darkgray: '#a9a9a9',
    darkgrey: '#a9a9a9',
    lightgray: '#d3d3d3',
    lightgrey: '#d3d3d3',
    gainsboro: '#dcdcdc',
    whitesmoke: '#f5f5f5',
    snow: '#fffafa',
    red: '#f00',
    maroon: '#800000',
    green: '#008000',
    lime: '#0f0',
    blue: '#00f',
    navy: '#000080',
    yellow: '#ff0',
    olive: '#808000',
    purple: '#800080',
    fuchsia: '#f0f',
    magenta: '#f0f',
    aqua: '#0ff',
    cyan: '#0ff',
    teal: '#008080',
    orange: '#ffa500',
    windowtext: '#000',
    buttontext: '#000',
    canvastext: '#000',
    window: '#fff',
    canvas: '#fff',
  }),
);

const SYSTEM: ReadonlySet<string> = new Set([
  'windowtext',
  'buttontext',
  'canvastext',
  'window',
  'canvas',
]);

export const isSystemColor = (token: string): boolean => SYSTEM.has(asciiLower(cssTrim(token)));

const clamp = (value: number, max: number): number => Math.min(max, Math.max(0, value));

const fromHex = (hex: string): Rgba => {
  const digits = hex.length <= 5 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1);
  const [r = 0, g = 0, b = 0, a = 255] = (digits.match(/../g) ?? []).map((pair) =>
    Number.parseInt(pair, 16),
  );
  return { r, g, b, a: a / 255 };
};

const channel = (part: string): number =>
  part.endsWith('%') ? (Number.parseFloat(part) * 255) / 100 : Number.parseFloat(part);

const alpha = (part: string | undefined): number => {
  if (part === undefined) {
    return 1;
  }
  return part.endsWith('%') ? Number.parseFloat(part) / 100 : Number.parseFloat(part);
};

const CSS_SPACES = /[ \t\n\r\f]+/;

const commaParts = (inner: string): string[] | null => {
  const parts = inner.split(',').map(cssTrim);
  return parts.length === 3 || parts.length === 4 ? parts : null;
};

const spaceParts = (inner: string): string[] | null => {
  const [channels = '', opacity, ...rest] = inner.split('/');
  const parts = cssTrim(channels).split(CSS_SPACES);
  if (parts.length !== 3 || rest.length > 0) {
    return null;
  }
  return opacity === undefined ? parts : [...parts, cssTrim(opacity)];
};

const fromRgb = (inner: string): Rgba | null => {
  const parts = inner.includes(',') ? commaParts(inner) : spaceParts(inner);
  if (parts === null || !parts.every((part) => NUMBER.test(part))) {
    return null;
  }
  const [r = '0', g = '0', b = '0', a] = parts;
  return {
    r: clamp(channel(r), 255),
    g: clamp(channel(g), 255),
    b: clamp(channel(b), 255),
    a: clamp(alpha(a), 1),
  };
};

export const parseCssColor = (token: string): Rgba | null => {
  const value = asciiLower(cssTrim(token));
  if (HEX.test(value)) {
    return fromHex(value);
  }
  const named = NAMED.get(value);
  if (named !== undefined) {
    return fromHex(named);
  }
  const rgb = RGB.exec(value);
  return rgb?.[1] === undefined ? null : fromRgb(rgb[1]);
};
