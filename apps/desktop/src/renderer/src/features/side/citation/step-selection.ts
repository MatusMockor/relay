import type { TextSpan } from './citation';

export interface SelectionStep {
  readonly unit: 'word' | 'line';
  readonly forward: boolean;
  readonly extend: boolean;
}

const STEPS: ReadonlyMap<string, Omit<SelectionStep, 'extend'>> = new Map([
  ['ArrowRight', { unit: 'word', forward: true }],
  ['ArrowLeft', { unit: 'word', forward: false }],
  ['ArrowDown', { unit: 'line', forward: true }],
  ['ArrowUp', { unit: 'line', forward: false }],
]);

const words = new Intl.Segmenter('sk', { granularity: 'word' });

const wordSpans = (text: string): TextSpan[] =>
  [...words.segment(text)]
    .filter((segment) => segment.isWordLike === true)
    .map(({ index, segment }) => ({ start: index, end: index + segment.length }));

const lineSpans = (text: string): TextSpan[] =>
  [...text.matchAll(/\S[^\n]*/g)].map((match) => ({
    start: match.index,
    end: match.index + match[0].trimEnd().length,
  }));

const move = (spans: readonly TextSpan[], current: TextSpan | null, forward: boolean) => {
  if (forward) {
    const next = spans.find((span) => span.start >= (current?.end ?? 0));
    return next ?? spans.at(-1) ?? null;
  }
  const previous = spans.findLast(
    (span) => span.end <= (current?.start ?? Number.POSITIVE_INFINITY),
  );
  return previous ?? spans[0] ?? null;
};

const extend = (spans: readonly TextSpan[], current: TextSpan, forward: boolean): TextSpan => {
  const target = forward
    ? spans.find((span) => span.end > current.end)
    : spans.findLast((span) => span.end < current.end && span.end > current.start);
  return { start: current.start, end: target?.end ?? current.end };
};

export const stepOfKey = (key: string, shift: boolean): SelectionStep | null => {
  const step = STEPS.get(key);
  return step === undefined ? null : { ...step, extend: shift };
};

export const stepSelection = (
  text: string,
  current: TextSpan | null,
  step: SelectionStep,
): TextSpan | null => {
  const spans = step.unit === 'word' ? wordSpans(text) : lineSpans(text);
  if (step.extend && current !== null) {
    return extend(spans, current, step.forward);
  }
  return move(spans, current, step.forward);
};
