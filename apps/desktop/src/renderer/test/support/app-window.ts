import type { MailClient } from '@relay/client';
import { createDemoMailClient, type DemoState } from '@relay/client/demo';
import { act, screen } from '@testing-library/react';
import { settle } from '../features-support';
import { deliverQueuedSends, UNDO_WINDOW_MS } from './composer';
import { renderApp, resetStores } from './render-app';

export interface OpenWindow {
  readonly client: MailClient;
  readonly end: () => void;
}

interface WindowOptions {
  readonly fullDisk?: boolean;
}

const windowOver = (state: DemoState, { fullDisk = false }: WindowOptions): OpenWindow => {
  const life = { ended: false };
  const whileOpen = () =>
    life.ended ? Promise.reject(new Error('Okno je zavreté')) : Promise.resolve();
  return {
    client: createDemoMailClient({
      state,
      aiStepMs: 0,
      outbox: whileOpen,
      draftWrites: () => (fullDisk ? Promise.reject(new Error('disk je plný')) : whileOpen()),
    }),
    end: () => {
      life.ended = true;
    },
  };
};

export const start = async (state: DemoState, options: WindowOptions = {}): Promise<OpenWindow> => {
  const opened = windowOver(state, options);
  renderApp({ demo: () => opened.client, undoSendMs: UNDO_WINDOW_MS });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  return opened;
};

export const closeWindow = () => {
  act(() => {
    window.dispatchEvent(new Event('beforeunload'));
  });
};

export const restart = async (
  opened: OpenWindow,
  state: DemoState,
  beforeStart: () => void = () => undefined,
): Promise<OpenWindow> => {
  closeWindow();
  await settle();
  const kept = Object.keys(window.localStorage).map(
    (key) => [key, window.localStorage.getItem(key) ?? ''] as const,
  );
  opened.end();
  await deliverQueuedSends();
  resetStores();
  kept.forEach(([key, value]) => {
    window.localStorage.setItem(key, value);
  });
  beforeStart();
  const next = await start(state);
  await settle();
  return next;
};
