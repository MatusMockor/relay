import { buildDemoState, type DemoState } from '@relay/client/demo';
import { sendQueue } from '@relay/client';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';
import { JsonRecoveryCopyRepository } from '../../../src/main/recovery/json-recovery-copy-repository';
import { resetStores } from '../../../src/renderer/test/support/render-app';
import { createTempDir } from '../../main/support/temp-dir';
import { type ClosingDesktopOptions, startDesktop } from './closing-desktop';

export const SHORT_DEADLINE_MS = 100;
export const UNSAVED = 'Mail „Zmluva“ sa nepodarilo uložiť. Text ostal odložený v tomto počítači.';
export const UNCERTAIN =
  'Nie je isté, či sa mail „Zmluva“ odoslal. Pozri Odoslané, text ostal odložený v tomto počítači.';

export const refuse = () => Promise.reject(new Error('server neodpovedá'));

export const notices = () =>
  screen
    .queryAllByRole('status')
    .map((item) => item.querySelector('span')?.textContent ?? '')
    .filter((text) => text.includes('odložený') || text.includes('sa neodoslal'));

export const openNotice = () => {
  act(() => {
    fireEvent.click(screen.getByRole('button', { name: 'Otvoriť' }));
  });
};

export const composedText = async (): Promise<string> => {
  const dialog = await screen.findByRole('dialog', { name: 'Nová správa' });
  return within(dialog).getByRole<HTMLTextAreaElement>('textbox', { name: 'Text správy' }).value;
};

export const bodies = (state: DemoState) => state.drafts.map(({ body }) => body);

export interface RecoveryDesktop {
  readonly state: DemoState;
  readonly recoveryCopies: JsonRecoveryCopyRepository;
  readonly start: (options?: Partial<ClosingDesktopOptions>) => ReturnType<typeof startDesktop>;
  readonly copies: () => Promise<string[]>;
  readonly settled: () => Promise<void>;
  readonly end: () => Promise<void>;
}

export const createRecoveryDesktop = async (): Promise<RecoveryDesktop> => {
  resetStores();
  const dir = await createTempDir();
  const recoveryCopies = new JsonRecoveryCopyRepository(dir.file('unsaved-mail.json'));
  const state = buildDemoState(new Date());
  const copies = async () => (await recoveryCopies.list()).map(({ content: { body } }) => body);
  return {
    state,
    recoveryCopies,
    start: (options = {}) => startDesktop({ state, recoveryCopies, ...options }),
    copies,
    settled: () =>
      waitFor(async () => {
        expect(await copies()).toEqual([]);
      }),
    end: async () => {
      sendQueue.resume();
      resetStores();
      await dir.remove();
    },
  };
};
