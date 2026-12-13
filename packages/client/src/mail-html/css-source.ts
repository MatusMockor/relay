import { keptCssRanges } from './css-comments';

export interface CommentFreeCss {
  readonly css: string;
  readonly sourceIndex: (index: number) => number;
}

interface Segment {
  readonly from: number;
  readonly source: number;
  readonly length: number;
}

const segmentsOf = (source: string): Segment[] => {
  let from = 0;
  return keptCssRanges(source).map(({ start, end }) => {
    const segment = { from, source: start, length: end - start };
    from += end - start;
    return segment;
  });
};

const segmentAt = (segments: readonly Segment[], index: number): Segment | undefined => {
  let low = 0;
  let high = segments.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const from = segments[middle]?.from ?? 0;
    low = from <= index ? middle : low;
    high = from <= index ? high : middle - 1;
  }
  return segments[low];
};

export const commentFreeCss = (source: string): CommentFreeCss => {
  const segments = segmentsOf(source);
  const css = segments.map(({ source: start, length }) => source.slice(start, start + length));
  return {
    css: css.join(''),
    sourceIndex: (index) => {
      const segment = segmentAt(segments, index);
      return segment === undefined ? source.length : segment.source + index - segment.from;
    },
  };
};
