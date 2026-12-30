import type { EmojiOption } from './emoji-options';
import type { EmojiSection, EmojiSectionId } from './emoji-sections';

export const EMOJI_COLUMNS = 9;
export const CELL_SIZE = 34;
export const HEADING_SIZE = 28;
export const VISIBLE_ROWS = 8;
export const VIEWPORT_HEIGHT = CELL_SIZE * VISIBLE_ROWS;

export interface HeadingRow {
  readonly kind: 'heading';
  readonly section: EmojiSectionId;
  readonly top: number;
}

export interface CellsRow {
  readonly kind: 'cells';
  readonly section: EmojiSectionId;
  readonly top: number;
  readonly first: number;
  readonly options: readonly EmojiOption[];
}

export type EmojiRow = HeadingRow | CellsRow;

export interface EmojiLayout {
  readonly rows: readonly EmojiRow[];
  readonly bands: readonly CellsRow[];
  readonly options: readonly EmojiOption[];
}

const chunk = (options: readonly EmojiOption[]): readonly (readonly EmojiOption[])[] =>
  Array.from({ length: Math.ceil(options.length / EMOJI_COLUMNS) }, (_, index) =>
    options.slice(index * EMOJI_COLUMNS, (index + 1) * EMOJI_COLUMNS),
  );

export const rowSize = (row: EmojiRow | undefined): number =>
  row?.kind === 'heading' ? HEADING_SIZE : CELL_SIZE;

export const emojiLayout = (sections: readonly EmojiSection[]): EmojiLayout => {
  const rows: EmojiRow[] = [];
  let top = 0;
  let first = 0;
  sections.forEach(({ id, options }) => {
    rows.push({ kind: 'heading', section: id, top });
    top += HEADING_SIZE;
    chunk(options).forEach((band) => {
      rows.push({ kind: 'cells', section: id, top, first, options: band });
      top += CELL_SIZE;
      first += band.length;
    });
  });
  return {
    rows,
    bands: rows.filter((row) => row.kind === 'cells'),
    options: sections.flatMap((section) => section.options),
  };
};

export const rowHasCell = (row: EmojiRow | undefined, cell: number): boolean =>
  row?.kind === 'cells' && cell >= row.first && cell < row.first + row.options.length;

const bandIndexOf = (layout: EmojiLayout, cursor: number): number =>
  layout.bands.findIndex((band) => cursor < band.first + band.options.length);

export const sectionStart = (layout: EmojiLayout, id: EmojiSectionId): CellsRow | undefined =>
  layout.bands.find((band) => band.section === id);

export const sectionAt = (layout: EmojiLayout, offset: number): EmojiSectionId | null =>
  layout.rows.findLast((row) => row.kind === 'heading' && row.top <= offset)?.section ?? null;

const VERTICAL_STEPS: Readonly<Record<string, number>> = {
  ArrowDown: 1,
  ArrowUp: -1,
  PageDown: VISIBLE_ROWS - 1,
  PageUp: 1 - VISIBLE_ROWS,
};

const HORIZONTAL_STEPS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowLeft: -1 };

const clamp = (value: number, max: number): number => Math.max(0, Math.min(max, value));

export const moveCursor = (layout: EmojiLayout, cursor: number, key: string): number | null => {
  const index = bandIndexOf(layout, cursor);
  const band = layout.bands[index];
  if (band === undefined) {
    return null;
  }
  if (key === 'Home') {
    return band.first;
  }
  if (key === 'End') {
    return band.first + band.options.length - 1;
  }
  const across = HORIZONTAL_STEPS[key];
  if (across !== undefined) {
    return clamp(cursor + across, layout.options.length - 1);
  }
  const down = VERTICAL_STEPS[key];
  if (down === undefined) {
    return null;
  }
  const target = layout.bands[clamp(index + down, layout.bands.length - 1)];
  if (target === undefined || target === band) {
    return cursor;
  }
  return target.first + Math.min(cursor - band.first, target.options.length - 1);
};

export const revealOffset = (layout: EmojiLayout, cursor: number, offset: number): number => {
  const band = layout.bands[bandIndexOf(layout, cursor)];
  if (band === undefined) {
    return offset;
  }
  const startsSection = sectionStart(layout, band.section) === band;
  const top = startsSection ? band.top - HEADING_SIZE : band.top;
  if (top < offset) {
    return top;
  }
  return Math.max(offset, band.top + CELL_SIZE - VIEWPORT_HEIGHT);
};
