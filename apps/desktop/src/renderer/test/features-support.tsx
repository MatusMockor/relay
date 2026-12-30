import { act, fireEvent, screen, within } from '@testing-library/react';
import { expect } from 'vitest';
import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import type { AiRunRequest } from '@relay/shared';
import type { Gate } from './support/gate';

export { type Gate, gate } from './support/gate';

export const demoClient = (): MailClient => createDemoMailClient({ aiStepMs: 0 });

export const emptyMailClient = (): MailClient =>
  createDemoMailClient({ aiStepMs: 0, state: { ...buildDemoState(new Date()), accounts: [] } });

export const pause = (ms = 0): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export const settle = async (ms = 20): Promise<void> => {
  await act(async () => {
    await pause(ms);
  });
};

export const press = (
  key: string,
  init: KeyboardEventInit = {},
  target: Element = document.activeElement ?? document.body,
): boolean => {
  let result = true;
  act(() => {
    result = fireEvent.keyDown(target, { key, ...init });
  });
  return result;
};

export const openThreadBySubject = async (subject: string): Promise<void> => {
  const list = await screen.findByRole('listbox', { name: 'Konverzácie' });
  const row = within(list)
    .getAllByRole('option')
    .find((item) => item.textContent.includes(subject));
  expect(row).toBeDefined();
  act(() => {
    fireEvent.click(row ?? document.body);
  });
  await screen.findByRole('heading', { level: 1, name: subject });
};

export const heldAi = (base: MailClient, held: Gate, requests: AiRunRequest[]): MailClient => ({
  ...base,
  runAi: (request, listener) => {
    requests.push(request);
    let stopped = false;
    let stop: () => void = () => undefined;
    void held.wait().then(() => {
      if (!stopped) {
        stop = base.runAi(request, listener);
      }
    });
    return () => {
      stopped = true;
      stop();
    };
  },
});
