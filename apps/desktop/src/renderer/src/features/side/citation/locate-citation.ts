import type { AnswerCitation, TextSpan } from './citation';

const occurrencesOf = (displayed: string, part: string, from = 0): number[] => {
  const found: number[] = [];
  let index = displayed.indexOf(part, from);
  while (index >= 0) {
    found.push(index);
    index = displayed.indexOf(part, index + 1);
  }
  return found;
};

const closest = (spans: readonly TextSpan[], distance: (span: TextSpan) => number) =>
  spans.reduce<TextSpan | null>(
    (best, span) => (best === null || distance(span) < distance(best) ? span : best),
    null,
  );

const hasContext = (displayed: string, citation: AnswerCitation, span: TextSpan): boolean =>
  displayed.slice(0, span.start).endsWith(citation.before) &&
  displayed.slice(span.end).startsWith(citation.after);

const sharedLength = (length: number, same: (index: number) => boolean): number => {
  let count = 0;
  while (count < length && same(count)) {
    count += 1;
  }
  return count;
};

const contextScore = (
  displayed: string,
  { before, after }: AnswerCitation,
  span: TextSpan,
): number =>
  sharedLength(
    before.length,
    (index) => displayed[span.start - 1 - index] === before[before.length - 1 - index],
  ) + sharedLength(after.length, (index) => displayed[span.end + index] === after[index]);

const byText = (displayed: string, citation: AnswerCitation): TextSpan | null => {
  const scored = occurrencesOf(displayed, citation.text).map((start) => {
    const span = { start, end: start + citation.text.length };
    return { span, score: contextScore(displayed, citation, span) };
  });
  const best = Math.max(...scored.map(({ score }) => score));
  return closest(
    scored.filter(({ score }) => score === best).map(({ span }) => span),
    (span) => Math.abs(span.start - citation.start),
  );
};

const startsOf = (displayed: string, before: string): number[] =>
  before === '' ? [0] : occurrencesOf(displayed, before).map((index) => index + before.length);

const endsOf = (displayed: string, after: string, from: number): number[] =>
  after === '' ? [displayed.length] : occurrencesOf(displayed, after, from);

const byContext = (displayed: string, citation: AnswerCitation): TextSpan | null => {
  if (citation.before === '' && citation.after === '') {
    return null;
  }
  const spans = startsOf(displayed, citation.before).flatMap((start) =>
    endsOf(displayed, citation.after, start)
      .filter((end) => end > start)
      .map((end) => ({ start, end })),
  );
  return closest(spans, (span) => Math.abs(span.end - span.start - citation.text.length));
};

export const locateCitation = (displayed: string, citation: AnswerCitation): TextSpan | null => {
  if (
    displayed.slice(citation.start, citation.end) === citation.text &&
    hasContext(displayed, citation, citation)
  ) {
    return { start: citation.start, end: citation.end };
  }
  return byText(displayed, citation) ?? byContext(displayed, citation);
};
