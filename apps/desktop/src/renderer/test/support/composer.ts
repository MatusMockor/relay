import { sendQueue } from '@relay/client';
import { act, screen } from '@testing-library/react';
import { menuCommandAction } from '../../src/features/updates/menu-command-actions';

export const requestComposer = (): void => {
  act(menuCommandAction({ command: 'compose' }));
};

export const openComposer = (): HTMLElement => {
  requestComposer();
  return screen.getByRole('dialog', { name: 'Nová správa' });
};

export const UNDO_WINDOW_MS = 60_000;

export const deliverQueuedSends = async (): Promise<void> => {
  await act(() => sendQueue.flushAll());
};

export const startQueuedSends = (): void => {
  act(() => {
    void sendQueue.flushAll();
  });
};
