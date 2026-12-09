import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { failingOn, hold } from '../support/action-gates';
import { disposeActionClients, expectFinished } from '../support/mail-actions-client';
import { mailActionsWorld, resetToastStores } from '../support/mail-actions-hook';

afterEach(() => {
  cleanup();
  resetToastStores();
  disposeActionClients();
});

describe('mail actions that fail', () => {
  it('brings the thread back without Späť when the action fails', async () => {
    const { base, run, types, toasts, first, queryClient } = mailActionsWorld({
      intercept: failingOn('done', 'Server neodpovedá'),
    });
    const { items } = await base.listThreads({ view: 'inbox' });
    const thread = await first('inbox', true);
    run(({ done }) => {
      done(thread);
    });
    await expectFinished(queryClient, ['done']);
    expect(toasts.toasts()).toMatchObject([{ message: 'Server neodpovedá', action: null }]);
    expect((await base.listThreads({ view: 'inbox' })).items).toEqual(items);
    expect(types()).toEqual(['done']);
  });

  it('drops a pending Späť when the action fails', async () => {
    const gate = hold();
    const { run, undo, types, toasts, first, queryClient } = mailActionsWorld({
      intercept: async (action) => {
        await gate.released;
        return failingOn('done', 'Server neodpovedá')(action);
      },
    });
    const thread = await first('inbox', true);
    run(({ done }) => {
      done(thread);
    });
    undo();
    act(gate.release);
    await waitFor(() => {
      expect(toasts.toasts()).toMatchObject([{ message: 'Server neodpovedá', action: null }]);
    });
    await expectFinished(queryClient, ['done']);
    expect(types()).toEqual(['done']);
  });

  it('shows the error and skips markUnread when the undo fails', async () => {
    const { base, run, undo, types, toasts, first, queryClient } = mailActionsWorld({
      intercept: failingOn('undone', 'Vrátenie zlyhalo'),
    });
    const thread = await first('inbox', true);
    run(({ done }) => {
      done(thread);
    });
    undo();
    await waitFor(() => {
      expect(toasts.toasts().map(({ message }) => message)).toContain('Vrátenie zlyhalo');
    });
    await expectFinished(queryClient, ['done', 'undone']);
    expect(types()).toEqual(['done', 'undone']);
    expect((await base.listThreads({ view: 'done' })).items.map(({ id }) => id)).toContain(
      thread.id,
    );
  });

  it('keeps the undo when only markUnread fails', async () => {
    const { run, undo, types, toasts, first, stored, queryClient } = mailActionsWorld({
      intercept: failingOn('markUnread', 'Neprečítané sa nepodarilo obnoviť'),
    });
    const thread = await first('inbox', true);
    run(({ done }) => {
      done(thread);
    });
    undo();
    await waitFor(() => {
      expect(toasts.toasts().map(({ message }) => message)).toContain(
        'Neprečítané sa nepodarilo obnoviť',
      );
    });
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(await stored(thread)).toMatchObject({ state: 'inbox', unread: false });
    expect(types()).toEqual(['done', 'undone', 'markUnread']);
    expect(toasts.toasts().filter(({ action }) => action !== null)).toEqual([]);
  });
});
