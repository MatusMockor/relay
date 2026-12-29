import type { MailClient } from '@relay/client';
import { act, fireEvent, screen } from '@testing-library/react';
import { expect } from 'vitest';

export const withBody = (
  base: MailClient,
  body: { readonly textBody: string; readonly htmlBody: string | null },
): MailClient => ({
  ...base,
  getThread: async (id) => {
    const detail = await base.getThread(id);
    return { ...detail, messages: detail.messages.map((message) => ({ ...message, ...body })) };
  },
});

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
