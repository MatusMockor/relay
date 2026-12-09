import { act, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { hold } from '../support/action-gates';
import {
  disposeActionClients,
  expectFinished,
  recordMutations,
} from '../support/mail-actions-client';
import { LATER, mailActionsWorld, resetToastStores } from '../support/mail-actions-hook';

afterEach(() => {
  cleanup();
  resetToastStores();
  disposeActionClients();
});

describe('repeating a mail action', () => {
  it('starts the same action only once while it runs', async () => {
    const gate = hold();
    const { run, types, toasts, first, queryClient } = mailActionsWorld({
      intercept: () => gate.released,
    });
    const thread = await first('inbox');
    run(({ done }) => {
      done(thread);
      done(thread);
    });
    const shown = toasts.toasts();
    expect(shown).toHaveLength(1);
    run(({ done }) => {
      done(thread);
    });
    expect(toasts.toasts()).toBe(shown);
    act(gate.release);
    await expectFinished(queryClient, ['done']);
    expect(types()).toEqual(['done']);
  });

  it('allows the same action again after the first one finishes', async () => {
    const { base, run, types, stored, first, queryClient } = mailActionsWorld();
    const thread = await first('inbox');
    run(({ done }) => {
      done(thread);
    });
    await expectFinished(queryClient, ['done']);
    await base.applyThreadAction(thread.id, { type: 'undone' });
    run(({ done }) => {
      done(thread);
    });
    await expectFinished(queryClient, ['done', 'done']);
    expect(types()).toEqual(['done', 'done']);
    expect((await stored(thread)).state).toBe('done');
  });

  it('never lets a pending Späť undo a newer action', async () => {
    const gate = hold();
    const { run, undo, types, stored, first, queryClient } = mailActionsWorld({
      intercept: () => gate.released,
    });
    const thread = await first('inbox');
    run(({ done }) => {
      done(thread);
    });
    undo();
    run(({ remind }) => {
      remind(thread, LATER);
    });
    act(gate.release);
    await expectFinished(queryClient, ['done', 'remind']);
    expect(types()).toEqual(['done', 'remind']);
    expect(await stored(thread)).toMatchObject({
      state: 'reminder',
      remindAt: LATER.toISOString(),
    });
  });

  it('repeats an action after its Späť', async () => {
    const gate = hold();
    const { run, undo, types, stored, first, queryClient } = mailActionsWorld({
      intercept: () => gate.released,
    });
    const thread = await first('inbox');
    run(({ done }) => {
      done(thread);
    });
    undo();
    run(({ done }) => {
      done(thread);
    });
    act(gate.release);
    await expectFinished(queryClient, ['done', 'done']);
    expect(types()).toEqual(['done', 'done']);
    expect((await stored(thread)).state).toBe('done');
  });

  it('undoes once and only after the action finishes', async () => {
    const gate = hold();
    const { run, types, toasts, latestToast, first, queryClient } = mailActionsWorld({
      intercept: ({ type }) => (type === 'done' ? gate.released : Promise.resolve()),
    });
    const mutations = recordMutations(queryClient);
    const thread = await first('inbox', true);
    run(({ done }) => {
      done(thread);
    });
    const id = latestToast()?.id ?? 0;
    act(() => {
      toasts.runAction(id);
      toasts.runAction(id);
    });
    expect(toasts.toasts().filter(({ action }) => action !== null)).toEqual([]);
    expect(mutations()).toEqual(['submitted done']);
    act(gate.release);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(mutations()).toEqual(
      ['done', 'undone', 'markUnread'].flatMap((type) => [`submitted ${type}`, `finished ${type}`]),
    );
    expect(types()).toEqual(['done', 'undone', 'markUnread']);
  });
});
