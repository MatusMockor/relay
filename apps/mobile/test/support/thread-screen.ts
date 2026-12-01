import type { MailClient } from '@relay/client';
import type { ThreadDetail, ThreadId } from '@relay/shared';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { expect } from 'vitest';
import { type MobileTab, useMobileUi } from '../../src/state/mobile-ui-store';
import { type ActionClient, type ActionClientOptions, actionClient } from './action-client';
import { renderMobile, type TestDependencies } from './render-mobile';

const FINGER = { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 };

export interface ThreadOptions extends ActionClientOptions {
  readonly origin?: MobileTab;
  readonly wrap?: (client: MailClient) => MailClient;
  readonly dependencies?: Partial<TestDependencies>;
}

export const openThread = (threadId: ThreadId, origin: MobileTab = 'mail'): void => {
  act(() => {
    useMobileUi.getState().openThread(threadId, origin);
  });
};

export const closeThread = (): void => {
  act(() => {
    useMobileUi.getState().closeThread();
  });
};

export const layer = (): HTMLElement => screen.getByRole('region', { name: 'Konverzácia' });

export const queryLayer = (): HTMLElement | null =>
  screen.queryByRole('region', { name: 'Konverzácia' });

export const messages = (): HTMLElement[] => [...layer().querySelectorAll<HTMLElement>('article')];

export const olderButtons = (): HTMLElement[] => [
  ...layer().querySelectorAll<HTMLElement>('article > button[aria-expanded]'),
];

export const barLabels = (): string[] =>
  [...layer().querySelectorAll('.m-thread-actions button')].map((button) => button.textContent);

export const renderThread = async (
  threadId: ThreadId,
  { origin, wrap = (client) => client, dependencies = {}, ...options }: ThreadOptions = {},
): Promise<ActionClient & ReturnType<typeof renderMobile> & { readonly detail: ThreadDetail }> => {
  const recorded = actionClient(options);
  const detail = structuredClone(await recorded.base.getThread(threadId));
  expect(detail.messages.length).toBeGreaterThan(0);
  const now = options.now ?? (() => new Date());
  const mobile = renderMobile({ now, ...dependencies, client: wrap(recorded.client) });
  openThread(threadId, origin);
  await within(layer()).findByRole('heading');
  return { ...mobile, ...recorded, detail };
};

export const findInbox = async (
  { base }: Pick<ActionClient, 'base'>,
  matches: (detail: ThreadDetail) => boolean,
): Promise<ThreadDetail> => {
  const { items } = await base.listThreads({ view: 'inbox' });
  const details = await Promise.all(items.map(({ id }) => base.getThread(id)));
  const found = details.find(matches);
  expect(found).toBeDefined();
  return found as ThreadDetail;
};

export const edge = (): HTMLElement => {
  const strip = layer().querySelector<HTMLElement>('.m-edge');
  expect(strip).not.toBeNull();
  return strip ?? document.body;
};

export const pressEdge = (x = 12, y = 300): void => {
  fireEvent.pointerDown(edge(), { ...FINGER, clientX: x, clientY: y });
};

export const moveEdgeTo = (x: number, y = 300): void => {
  fireEvent.pointerMove(edge(), { ...FINGER, clientX: x, clientY: y });
};

export const releaseEdge = (x: number, y = 300): void => {
  fireEvent.pointerUp(queryLayer() === null ? document.body : edge(), {
    ...FINGER,
    clientX: x,
    clientY: y,
  });
};

export const dragEdge = (to: number): void => {
  pressEdge();
  moveEdgeTo(60);
  moveEdgeTo(to);
  releaseEdge(to);
};
