import type { MailClient } from '@relay/client';
import type { AiRunRequest, ThreadId } from '@relay/shared';
import { act, fireEvent, within } from '@testing-library/react';
import { expect } from 'vitest';
import { rangeOfSpan } from '../../src/features/side/citation/answer-range';
import { recordingClient } from './chat-composer';

const zeroRect = (): DOMRect => new DOMRect(0, 0, 0, 0);

export const installSelectionGeometry = (): Map<string, Set<Range>> => {
  const registry = new Map<string, Set<Range>>();
  Object.defineProperty(globalThis, 'CSS', {
    configurable: true,
    value: { highlights: registry },
  });
  Object.defineProperty(globalThis, 'Highlight', {
    configurable: true,
    value: class extends Set<Range> {
      constructor(...ranges: Range[]) {
        super(ranges);
      }
    },
  });
  Object.defineProperty(globalThis, 'DOMRect', {
    configurable: true,
    value: class {
      constructor(
        readonly left: number,
        readonly top: number,
        readonly width: number,
        readonly height: number,
      ) {}
      get right() {
        return this.left + this.width;
      }
      get bottom() {
        return this.top + this.height;
      }
    },
  });
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: zeroRect,
  });
  return registry;
};

export const answeringClient = (
  requests: AiRunRequest[],
  text: string,
  references: ThreadId[] = [],
): MailClient => {
  const base = recordingClient(requests);
  return {
    ...base,
    runAi: (request, listener) => {
      requests.push(request);
      listener({ type: 'started', runner: 'claude' });
      listener({ type: 'completed', output: { kind: 'chatAnswer', text, references } });
      return () => undefined;
    },
  };
};

export const answers = (pane: HTMLElement): HTMLElement[] =>
  within(pane).queryAllByRole('group', { name: /^Odpoveď AI/ });

export const textOf = (answer: HTMLElement | undefined): HTMLElement => {
  const text = answer?.querySelector<HTMLElement>('.ans-text') ?? null;
  expect(text).not.toBeNull();
  return text as HTMLElement;
};

export const announceSelection = () => {
  act(() => {
    fireEvent(document, new Event('selectionchange'));
  });
};

export const selectRange = (range: Range) => {
  const selection = document.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  announceSelection();
};

export const selectText = (answer: HTMLElement | undefined, text: string) => {
  const root = textOf(answer);
  const start = root.textContent.indexOf(text);
  expect(start).toBeGreaterThanOrEqual(0);
  selectRange(rangeOfSpan(root, { start, end: start + text.length }));
};
