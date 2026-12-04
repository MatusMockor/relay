export const palette = {
  bg: '#0b0d12',
  panel: '#101319',
  raised: '#171b24',
  line: '#252b39',
  fg: '#f1f3f8',
  fg2: '#c4c8d3',
  fg3: '#a6abb6',
  muted: '#9096a6',
  accent: '#8ea2ff',
  accentInk: '#0b0d12',
  ok: '#5fd39a',
  warn: '#f2b45a',
  bad: '#ff7a7a',
  jiraText: '#9cc4ff',
} as const satisfies Record<string, `#${string}`>;

export type PaletteToken = keyof typeof palette;
