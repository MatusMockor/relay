import type { MailClient } from '@relay/client';
import {
  buildDemoState,
  createDemoMailClient,
  type DemoMailClientOptions,
  demoIds,
  type DemoState,
} from '@relay/client/demo';
import type { Draft, Message } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';
import { press } from '../features-support';
import { UNDO_WINDOW_MS } from './composer';
import { renderApp } from './render-app';

export const LUNCH = demoIds.thread('c-lunch');
export const STORED = { name: 'Pôvodný Adresát', email: 'povodny@firma.sk' };

export const lunchMessages = (state: DemoState): Message[] =>
  state.threads.get(LUNCH)?.messages ?? [];

const withNewerMessage = (state: DemoState): void => {
  const record = state.threads.get(LUNCH);
  const [first] = lunchMessages(state);
  expect(record).toBeDefined();
  expect(first).toBeDefined();
  if (record !== undefined && first !== undefined) {
    record.messages = [
      ...record.messages,
      {
        ...first,
        id: demoIds.message('c-lunch-newer'),
        from: { name: 'Niekto Iný', email: 'iny@firma.sk' },
        replyTo: [],
      },
    ];
  }
};

export const lunchDraft = (state: DemoState): Draft => {
  const draft = state.drafts.find(({ id }) => id === demoIds.draft('lunch'));
  expect(draft).toBeDefined();
  return draft as Draft;
};

export const seeded = (patch: Partial<Draft> = {}): DemoState => {
  const state = buildDemoState(new Date());
  withNewerMessage(state);
  state.drafts = state.drafts.map((draft) =>
    draft.id === demoIds.draft('lunch') ? { ...draft, to: [STORED], ...patch } : draft,
  );
  return state;
};

export const start = async (
  state: DemoState,
  options: Pick<DemoMailClientOptions, 'draftWrites' | 'draftReads' | 'outbox'> = {},
): Promise<MailClient> => {
  const client = createDemoMailClient({ state, aiStepMs: 0, ...options });
  renderApp({ demo: () => client, undoSendMs: UNDO_WINDOW_MS });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  return client;
};

export const openFromDrafts = async (subject: string) => {
  press('g', {}, document.body);
  press('d', {}, document.body);
  const list = await screen.findByRole('listbox', { name: 'Konverzácie' });
  const row = await waitFor(() => {
    const found = within(list)
      .getAllByRole('option')
      .find((item) => item.textContent.includes(subject));
    expect(found).toBeDefined();
    return found;
  });
  act(() => {
    fireEvent.click(row ?? document.body);
  });
};

export const replyField = () =>
  screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Odpoveď' });

export const recipient = () => document.querySelector('#cmp .to-n')?.textContent;

export const change = (element: HTMLElement, value: string) => {
  act(() => {
    fireEvent.change(element, { target: { value } });
  });
};

export const bodies = (state: DemoState) => state.drafts.map(({ body }) => body);
