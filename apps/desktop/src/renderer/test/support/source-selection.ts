import type { MailClient } from '@relay/client';
import {
  buildDemoState,
  createDemoMailClient,
  type DemoAiRunner,
  type DemoState,
} from '@relay/client/demo';
import type { AiRunRequest } from '@relay/shared';
import { act, fireEvent, screen } from '@testing-library/react';
import { expect } from 'vitest';

export interface MailBody {
  readonly textBody: string;
  readonly htmlBody: string | null;
}

const answeringRunner =
  (requests: AiRunRequest[], text: string): DemoAiRunner =>
  (request, listener) => {
    requests.push(request);
    queueMicrotask(() => {
      listener({ type: 'started', runner: 'claude' });
      listener({ type: 'completed', output: { kind: 'chatAnswer', text, references: [] } });
    });
    return () => undefined;
  };

const stateWith = (body: MailBody | null): DemoState => {
  const state = buildDemoState(new Date());
  if (body !== null) {
    state.threads.forEach((record) => {
      record.messages = record.messages.map((message) => ({ ...message, ...body }));
    });
  }
  return state;
};

export const clientAnswering = (
  requests: AiRunRequest[],
  text: string,
  body: MailBody | null = null,
): MailClient =>
  createDemoMailClient({ state: stateWith(body), aiRunner: answeringRunner(requests, text) });

export const askBar = (): HTMLElement | null =>
  screen.queryByRole('group', { name: 'Označený text správy' });

const textNodes = (root: Element): Text[] => {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found: Text[] = [];
  while (walker.nextNode() !== null) {
    found.push(walker.currentNode as Text);
  }
  return found;
};

export const rangeFromTo = (first: Element, from: string, last: Element, to: string): Range => {
  const start = textNodes(first).find((node) => node.data.includes(from));
  const end = textNodes(last).find((node) => node.data.includes(to));
  expect(start).toBeDefined();
  expect(end).toBeDefined();
  const range = first.ownerDocument.createRange();
  if (start !== undefined && end !== undefined) {
    range.setStart(start, start.data.indexOf(from));
    range.setEnd(end, end.data.indexOf(to) + to.length);
  }
  return range;
};

const fireAt = (target: Document | Element, event: Event) => {
  act(() => {
    fireEvent(target, event);
  });
};

export const pressPointer = (owner: Document): void => {
  fireAt(owner, new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
};

export const releasePointer = (owner: Document): void => {
  fireAt(owner, new MouseEvent('pointerup', { bubbles: true, button: 0 }));
};

export const setSelection = (range: Range): void => {
  const owner = range.startContainer.ownerDocument ?? document;
  const selection = owner.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  fireAt(owner, new Event('selectionchange'));
};

export const markText = (root: Element, text: string): void => {
  const owner = root.ownerDocument;
  pressPointer(owner);
  setSelection(rangeFromTo(root, text, root, text));
  releasePointer(owner);
};
