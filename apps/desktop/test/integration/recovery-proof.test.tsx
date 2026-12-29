// @vitest-environment jsdom
import './support/node-abort-globals';
import { queryKeys } from '@relay/client/react';
import { demoIds, type DemoState } from '@relay/client/demo';
import type { DraftContent } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gate, openThreadBySubject, press, settle } from '../../src/renderer/test/features-support';
import { startQueuedSends } from '../../src/renderer/test/support/composer';
import { testQueryClient } from '../../src/renderer/test/support/render-app';
import { change, type ClosingDesktopOptions, writeMessage } from './support/closing-desktop';
import {
  bodies,
  composedText,
  createRecoveryDesktop,
  notices,
  openNotice,
  type RecoveryDesktop,
  refuse,
  SHORT_DEADLINE_MS,
  UNCERTAIN,
} from './support/recovery-desktop';

const CHANGED = 'Zmenená odpoveď';
const LUNCH = demoIds.draft('lunch');
const LUNCH_TWIN = demoIds.draft('twin');

describe('when a recovery copy may disappear', () => {
  let desktop: RecoveryDesktop;
  let state: DemoState;
  const start: RecoveryDesktop['start'] = (options) => desktop.start(options);

  beforeEach(async () => {
    desktop = await createRecoveryDesktop();
    ({ state } = desktop);
  });
  afterEach(() => desktop.end());

  const editReply = async (options: Partial<ClosingDesktopOptions> = {}) => {
    const first = await start({ draftWrites: refuse, ...options });
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    change(await screen.findByRole('textbox', { name: 'Odpoveď' }), CHANGED);
    return first;
  };

  const changeLunch = (body: string) => {
    state.drafts = state.drafts.map((draft) =>
      draft.id === LUNCH ? { ...draft, body, updatedAt: new Date().toISOString() } : draft,
    );
  };

  const offered = () =>
    waitFor(() => {
      expect(notices()).toHaveLength(1);
    });

  it('keeps the newer draft although the list was refreshed before the window closed', async () => {
    const queryClient = testQueryClient();
    const first = await editReply({ queryClient });
    changeLunch('Text z iného zariadenia');
    await act(() => queryClient.invalidateQueries({ queryKey: queryKeys.drafts() }));
    await first.close();

    await start();
    await offered();
    openNotice();
    await desktop.settled();
    expect(bodies(state)).toEqual(expect.arrayContaining(['Text z iného zariadenia', CHANGED]));
  });

  it('never changes the draft it came from', async () => {
    const before = state.drafts.find(({ id }) => id === LUNCH);
    await (await editReply()).close();
    await start();
    await offered();
    openNotice();
    await desktop.settled();
    expect(state.drafts.find(({ id }) => id === LUNCH)).toEqual(before);
    expect(bodies(state).filter((body) => body === CHANGED)).toHaveLength(1);
  });

  it('opens the draft that already has the same text', async () => {
    await (await editReply()).close();
    await start({ draftReads: () => Promise.resolve() });
    await offered();
    changeLunch(CHANGED);
    const count = state.drafts.length;
    openNotice();
    await desktop.settled();
    expect(state.drafts).toHaveLength(count);
    expect(await screen.findByRole('textbox', { name: 'Odpoveď' })).toHaveProperty(
      'value',
      CHANGED,
    );
  });

  it('is still offered when its draft is gone', async () => {
    await (await editReply()).close();
    state.drafts = state.drafts.filter(({ id }) => id !== LUNCH);
    await start();
    await offered();
    expect(await desktop.copies()).toEqual([CHANGED]);
  });

  it('is still offered when a draft only starts with the same text', async () => {
    await (await editReply()).close();
    changeLunch(`${CHANGED} a pokračovanie`);
    await start();
    await offered();
    expect(await desktop.copies()).toEqual([CHANGED]);
  });

  it('is still offered when the same text has other recipients', async () => {
    await (await editReply()).close();
    state.drafts = state.drafts.map((draft) =>
      draft.id === LUNCH
        ? { ...draft, body: CHANGED, cc: [{ name: null, email: 'kopia@firma.sk' }] }
        : draft,
    );
    await start();
    await offered();
  });

  it('is restored once when its button is clicked twice', async () => {
    const first = await start({ draftWrites: refuse });
    writeMessage('Dvojklik');
    await first.close();
    const saving = gate();
    await start({ draftWrites: () => saving.wait() });
    await offered();
    openNotice();
    openNotice();
    await settle();
    saving.open();
    await desktop.settled();
    await settle();
    expect(bodies(state).filter((body) => body === 'Dvojklik')).toHaveLength(1);
  });

  it('can be opened again after the first attempt failed', async () => {
    let works = false;
    await (await editReply()).close();
    await start({ draftWrites: () => (works ? Promise.resolve() : refuse()) });
    await offered();
    openNotice();
    await settle();
    expect(await desktop.copies()).toEqual([CHANGED]);

    works = true;
    openNotice();
    await desktop.settled();
    expect(bodies(state).filter((body) => body === CHANGED)).toHaveLength(1);
  });

  const leaveWhileSending = async () => {
    const first = await start({
      outbox: () => gate().wait(),
      draftWrites: refuse,
      deadlineMs: SHORT_DEADLINE_MS,
    });
    press('Enter', { ctrlKey: true }, writeMessage('Práve odchádza'));
    startQueuedSends();
    await first.close();
  };

  const dialog = () => screen.findByRole('alertdialog', { name: 'Otvoriť mail znova?' });

  const answer = async (name: RegExp) => {
    const button = within(await dialog()).getByRole('button', { name });
    act(() => {
      fireEvent.click(button);
    });
  };

  it('asks before a mail with an unknown result becomes a draft', async () => {
    await leaveWhileSending();
    await start({ sentLookups: refuse });
    await waitFor(() => {
      expect(notices()).toEqual([UNCERTAIN]);
    });
    openNotice();
    await answer(/^Zrušiť/);
    await settle();
    expect(bodies(state)).not.toContain('Práve odchádza');
    expect(await desktop.copies()).toEqual(['Práve odchádza']);

    openNotice();
    await answer(/^Otvoriť ako koncept/);
    expect(await composedText()).toBe('Práve odchádza');
    await desktop.settled();
  });

  it('says when the mail is not among the sent ones', async () => {
    await leaveWhileSending();
    await start();
    await waitFor(() => {
      expect(notices()).toEqual([
        'Mail „Zmluva“ sa v Odoslaných nenašiel. Text ostal odložený v tomto počítači.',
      ]);
    });
  });

  it('knows a sent reply from its thread when the lookup does not work', async () => {
    const sending = gate();
    const thread = demoIds.thread('fl-dph');
    const first = await start({
      outbox: () => sending.wait(),
      draftWrites: refuse,
      deadlineMs: SHORT_DEADLINE_MS,
    });
    await openThreadBySubject('Podklady k DPH za október');
    press('r', {}, document.body);
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    change(area, 'Odoslaná odpoveď');
    press('Enter', { ctrlKey: true }, area);
    startQueuedSends();
    await first.close();
    const [copy] = await desktop.recoveryCopies.list();
    expect(copy?.content.inReplyToThreadId).toBe(thread);
    sending.open();
    await waitFor(() => {
      expect(state.threads.get(thread)?.messages.at(-1)?.textBody).toBe('Odoslaná odpoveď');
    });
    await desktop.recoveryCopies.put(copy as NonNullable<typeof copy>);

    await start({ sentLookups: refuse });
    await desktop.settled();
    expect(notices()).toEqual([]);
  });

  it('keeps the warning when the text of an unknown send is already in the drafts', async () => {
    await leaveWhileSending();
    const [copy] = await desktop.recoveryCopies.list();
    const stamp = new Date().toISOString();
    const content = copy?.content as DraftContent;
    state.drafts.push({ ...content, id: LUNCH_TWIN, createdAt: stamp, updatedAt: stamp });
    await start({ sentLookups: refuse });
    await desktop.settled();
    const text = await screen.findByText(
      'Nie je isté, či sa mail „Zmluva“ odoslal. Pozri Odoslané, jeho text je v Konceptoch.',
    );
    expect(text).toBeDefined();
    openNotice();
    await answer(/^Otvoriť ako koncept/);
    expect(await composedText()).toBe('Práve odchádza');
  });

  it('keeps the warning when the response about the saved draft of an unknown send was lost', async () => {
    let closing = false;
    const first = await start({
      outbox: refuse,
      draftWrites: async () => {
        const [copy] = closing ? await desktop.recoveryCopies.list() : [];
        if (copy !== undefined) {
          const stamp = new Date().toISOString();
          state.drafts.push({
            ...copy.content,
            id: LUNCH_TWIN,
            createdAt: stamp,
            updatedAt: stamp,
          });
        }
        await refuse();
      },
    });
    press('Enter', { ctrlKey: true }, writeMessage('Práve odchádza'));
    startQueuedSends();
    await screen.findByText(/^Nie je isté, či sa mail odoslal/);
    closing = true;
    await first.close();
    expect(await desktop.copies()).toEqual(['Práve odchádza']);

    await start({ sentLookups: refuse });
    await desktop.settled();
    expect(bodies(state).filter((body) => body === 'Práve odchádza')).toHaveLength(1);
    expect(
      await screen.findByText(
        'Nie je isté, či sa mail „Zmluva“ odoslal. Pozri Odoslané, jeho text je v Konceptoch.',
      ),
    ).toBeDefined();
    openNotice();
    await answer(/^Otvoriť ako koncept/);
    expect(await composedText()).toBe('Práve odchádza');
  });

  it('does not take an unknown answer of the lookup for a mail that was not sent', async () => {
    await leaveWhileSending();
    await start({ sentLookups: () => Promise.resolve({ status: 'unknown' }) });
    await waitFor(() => {
      expect(notices()).toEqual([UNCERTAIN]);
    });
  });
});
