import { answerElement, answerTextOf, rangeOfSpan } from './answer-range';
import type { AnswerCitation } from './citation';
import { locateCitation } from './locate-citation';

export const CITATION_HIGHLIGHT = 'relay-citation';
const HIGHLIGHT_MS = 2_400;

let timer: ReturnType<typeof setTimeout> | undefined;

export const clearHighlight = (): void => {
  if (timer === undefined) {
    return;
  }
  clearTimeout(timer);
  timer = undefined;
  CSS.highlights.delete(CITATION_HIGHLIGHT);
};

const highlight = (range: Range): void => {
  clearTimeout(timer);
  CSS.highlights.set(CITATION_HIGHLIGHT, new Highlight(range));
  timer = setTimeout(clearHighlight, HIGHLIGHT_MS);
};

export const scrollToRange = (log: Element, range: Range): void => {
  const view = log.getBoundingClientRect();
  const target = range.getBoundingClientRect();
  if (target.top >= view.top && target.bottom <= view.bottom) {
    return;
  }
  log.scrollTop += target.top - view.top - Math.max(0, (view.height - target.height) / 2);
};

export const revealCitation = (log: Element, citation: AnswerCitation): void => {
  const answer = answerElement(log, citation.turnId);
  const root = answer === null ? null : answerTextOf(answer);
  if (root === null) {
    return;
  }
  const displayed = root.textContent;
  const span = locateCitation(displayed, citation) ?? { start: 0, end: displayed.length };
  const range = rangeOfSpan(root, span);
  scrollToRange(log, range);
  highlight(range);
};
