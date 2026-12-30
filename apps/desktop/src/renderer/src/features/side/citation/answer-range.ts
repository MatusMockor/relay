import { type AnswerCitation, citationAt, type TextSpan } from './citation';

const ANSWER = '[data-answer-turn]';
const ANSWER_TEXT = '.ans-text';

const elementOf = (node: Node): Element | null =>
  node instanceof Element ? node : node.parentElement;

export const answerTextOf = (answer: Element): Element | null => answer.querySelector(ANSWER_TEXT);

export const answerElement = (log: Element, turnId: number): HTMLElement | null =>
  log.querySelector<HTMLElement>(`[data-answer-turn="${String(turnId)}"]`);

const lengthTo = (root: Element, node: Node, offset: number): number => {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(node, offset);
  return range.toString().length;
};

const endOffset = (root: Element, range: Range): number | null => {
  if (root.contains(range.endContainer)) {
    return lengthTo(root, range.endContainer, range.endOffset);
  }
  const overflow = range.cloneRange();
  overflow.setStartAfter(root);
  return overflow.toString().trim() === '' ? root.textContent.length : null;
};

export const spanOfRange = (root: Element, range: Range): TextSpan | null => {
  if (!root.contains(range.startContainer)) {
    return null;
  }
  const end = endOffset(root, range);
  return end === null
    ? null
    : { start: lengthTo(root, range.startContainer, range.startOffset), end };
};

export const citationOfRange = (log: Element, range: Range): AnswerCitation | null => {
  const answer = elementOf(range.startContainer)?.closest(ANSWER) ?? null;
  if (answer === null || !log.contains(answer)) {
    return null;
  }
  const root = answerTextOf(answer);
  const span = root === null ? null : spanOfRange(root, range);
  if (root === null || span === null) {
    return null;
  }
  return citationAt(Number(answer.getAttribute('data-answer-turn')), root.textContent, span);
};

interface Boundary {
  readonly node: Node;
  readonly offset: number;
}

const boundaryAt = (root: Element, offset: number, inclusive: boolean): Boundary => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let passed = 0;
  let node = walker.nextNode();
  while (node !== null) {
    const length = node.textContent?.length ?? 0;
    if (offset < passed + length || (inclusive && offset === passed + length)) {
      return { node, offset: offset - passed };
    }
    passed += length;
    node = walker.nextNode();
  }
  return { node: root, offset: root.childNodes.length };
};

export const rangeOfSpan = (root: Element, span: TextSpan): Range => {
  const start = boundaryAt(root, span.start, false);
  const end = boundaryAt(root, span.end, true);
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range;
};
