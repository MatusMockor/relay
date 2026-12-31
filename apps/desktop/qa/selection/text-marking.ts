import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { dragHeld, type Point } from '../app/raw-mouse';
import { eventually } from '../greenmail/eventually';

export interface MarkedPlace {
  readonly root: string;
  readonly text: string;
}

const HTML_FRAME = '.html-mail iframe';

const edgesOf = (page: Page, place: MarkedPlace): Promise<readonly [Point, Point] | null> =>
  page.evaluate(
    ({ root, text, frameSelector }) => {
      const outer = document.querySelector(root);
      const frame = outer?.matches(frameSelector) === true ? (outer as HTMLIFrameElement) : null;
      const scope = frame?.contentDocument?.body ?? outer;
      if (scope === null) {
        return null;
      }
      scope.ownerDocument.getSelection()?.removeAllRanges();
      const walker = scope.ownerDocument.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
      while (walker.nextNode() !== null) {
        const node = walker.currentNode as Text;
        const start = node.data.indexOf(text);
        if (start >= 0) {
          const range = scope.ownerDocument.createRange();
          node.parentElement?.scrollIntoView({ block: 'center' });
          const [first, last] = [start, start + text.length - 1].map((from) => {
            range.setStart(node, from);
            range.setEnd(node, from + 1);
            return range.getBoundingClientRect();
          });
          if (first === undefined || last === undefined) {
            return null;
          }
          const offset = frame?.getBoundingClientRect() ?? { left: 0, top: 0 };
          return [
            { x: offset.left + first.left + 1, y: offset.top + first.top + first.height / 2 },
            { x: offset.left + last.right, y: offset.top + last.top + last.height / 2 },
          ] as const;
        }
      }
      return null;
    },
    { ...place, frameSelector: HTML_FRAME },
  );

const settledEdges = async (
  page: Page,
  place: MarkedPlace,
): Promise<readonly [Point, Point] | null> => {
  let previous = '';
  let edges: readonly [Point, Point] | null = null;
  await eventually(async () => {
    const before = previous;
    edges = await edgesOf(page, place);
    previous = JSON.stringify(edges);
    return edges !== null && before === previous;
  }, Boolean);
  return edges;
};

export const inHtmlMail = (text: string): MarkedPlace => ({ root: HTML_FRAME, text });

export const inTextMail = (text: string): MarkedPlace => ({ root: '#thread .msg .txt', text });

export const holdMark = async (page: Page, place: MarkedPlace): Promise<() => Promise<void>> => {
  const edges = await settledEdges(page, place);
  assert.ok(edges, `the text is shown: ${place.text}`);
  return dragHeld(page, ...edges);
};

export const mark = async (page: Page, place: MarkedPlace): Promise<void> => {
  const release = await holdMark(page, place);
  await release();
};
