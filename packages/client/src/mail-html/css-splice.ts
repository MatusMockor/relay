import { LINE_COLOR, MUTED_COLOR } from './color-policy';

export interface CssEdit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

const HEX = /^#[0-9a-f]{6}$/;
const RGBA = /^rgba\(\d{1,3},\d{1,3},\d{1,3},(?:0|1|0\.\d{1,3})\)$/;
const STYLE_END = /<\/style/i;
const KEPT_STYLE = ';';
const FIXED: ReadonlySet<string> = new Set([
  '',
  KEPT_STYLE,
  MUTED_COLOR,
  LINE_COLOR,
  `color:${MUTED_COLOR};`,
]);

const isSafeText = ({ text }: CssEdit): boolean =>
  FIXED.has(text) || HEX.test(text) || RGBA.test(text);

const isOrdered = (edits: readonly CssEdit[], length: number): boolean =>
  edits.every(
    (edit, index) =>
      edit.start <= edit.end && edit.end <= length && edit.start >= (edits[index - 1]?.end ?? 0),
  );

const outside = (text: string, spans: readonly Omit<CssEdit, 'text'>[]): string =>
  [...spans, { start: text.length, end: text.length }]
    .map((span, index) => text.slice(spans[index - 1]?.end ?? 0, span.start))
    .join('');

const spliced = (source: string, edits: readonly CssEdit[]): string => {
  const parts: string[] = [];
  let cursor = 0;
  edits.forEach((edit) => {
    parts.push(source.slice(cursor, edit.start), edit.text);
    cursor = edit.end;
  });
  parts.push(source.slice(cursor));
  return parts.join('');
};

const spansIn = (edits: readonly CssEdit[]): Omit<CssEdit, 'text'>[] => {
  let shift = 0;
  return edits.map((edit) => {
    const start = edit.start + shift;
    shift += edit.text.length - (edit.end - edit.start);
    return { start, end: start + edit.text.length };
  });
};

export const shiftedEdits = (edits: readonly CssEdit[], offset: number): CssEdit[] =>
  edits.map((edit) => ({ ...edit, start: edit.start + offset, end: edit.end + offset }));

export const splicedCss = (source: string, edits: readonly CssEdit[]): string | null => {
  const ordered = [...edits].sort((left, right) => left.start - right.start);
  if (!isOrdered(ordered, source.length) || !ordered.every(isSafeText)) {
    return null;
  }
  const output = spliced(source, ordered);
  if (outside(output, spansIn(ordered)) !== outside(source, ordered) || STYLE_END.test(output)) {
    return null;
  }
  return output;
};

const keptStyleEdit = (edit: CssEdit): CssEdit =>
  edit.text === '' ? { ...edit, text: KEPT_STYLE } : edit;

export const spliceStyle = (element: Element, edits: readonly CssEdit[]): boolean => {
  if (edits.length === 0) {
    return true;
  }
  const source = element.getAttribute('style') ?? '';
  const spliced = splicedCss(source, edits);
  const style = spliced === '' ? splicedCss(source, edits.map(keptStyleEdit)) : spliced;
  if (style !== null) {
    element.setAttribute('style', style);
  }
  return style !== null;
};

export const spliceSheet = (sheet: Element, edits: readonly CssEdit[]): boolean => {
  if (edits.length === 0) {
    return true;
  }
  const css = splicedCss(sheet.textContent, edits);
  if (css !== null) {
    sheet.textContent = css;
  }
  return css !== null;
};
