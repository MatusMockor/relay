import { remindPresets } from '@relay/client';
import type { ThreadSummary } from '@relay/shared';
import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { failingOn, hold } from '../support/action-gates';
import { allDone, taskStates } from '../support/task-completion-client';
import { expectFinished, toastText, undo } from '../support/task-completion-toasts';
import { type CompletionWorld, renderCompletion } from '../support/task-completion-world';

type Start = (world: CompletionWorld, thread: ThreadSummary) => void;

const ACTIONS: readonly (readonly [string, Start])[] = [
  [
    'Hotovo of the mail list',
    ({ hook }, thread) => {
      hook.result.current.mail.done(thread);
    },
  ],
  [
    'a reminder of the mail list',
    ({ hook }, thread) => {
      const [preset] = remindPresets(new Date());
      hook.result.current.mail.remind(thread, preset?.date ?? new Date());
    },
  ],
];

const expectBlocked = (world: CompletionWorld, start: Start): void => {
  const shown = world.toasts.toasts();
  const sent = world.types().length;
  act(() => {
    start(world, world.thread);
  });
  expect(world.toasts.toasts()).toBe(shown);
  expect(world.types()).toHaveLength(sent);
};

describe('mail actions on a thread that is being completed', () => {
  it.each(ACTIONS)('blocks %s and keeps Späť of the completion', async (_name, start) => {
    const gate = hold();
    const world = await renderCompletion({
      onUpdate: () => gate.released,
      intercept: failingOn('remind', 'Pripomienka zlyhala'),
    });
    const { base, queryClient, items, toasts } = world;
    const states = await taskStates(base);
    const before = await world.stored();
    world.check();
    expectBlocked(world, start);
    act(gate.release);
    await expectFinished(queryClient, ['done']);
    expect(await world.stored()).toMatchObject({ state: 'done' });
    expect(await taskStates(base)).toEqual(allDone(states));
    expect(toastText(toasts)).toBe('Hotovo');
    undo(toasts);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(await taskStates(base)).toEqual(states);
    expect(await world.stored()).toEqual(before);
    await world.expectShown(items);
  });

  it.each(ACTIONS)('blocks %s until the undo has restored unread', async (_name, start) => {
    const gate = hold();
    const world = await renderCompletion({
      intercept: (action) => (action.type === 'markUnread' ? gate.released : Promise.resolve()),
    });
    const { queryClient, toasts, types } = world;
    const before = await world.stored();
    world.check();
    undo(toasts);
    await waitFor(() => {
      expect(types()).toEqual(['done', 'undone', 'markUnread']);
    });
    expectBlocked(world, start);
    expect(toastText(toasts)).toBeNull();
    act(gate.release);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(await world.stored()).toEqual(before);
  });

  it('blocks a concurrent return and hides its button', async () => {
    const gate = hold();
    const world = await renderCompletion({
      intercept: (action) => (action.type === 'undone' ? gate.released : Promise.resolve()),
    });
    const { base, queryClient, toasts, types } = world;
    const states = await taskStates(base);
    const before = await world.stored();
    world.check();
    await expectFinished(queryClient, ['done']);
    const done = await world.stored();
    const [card] = toasts.toasts();
    act(() => {
      toasts.runAction(card?.id ?? 0);
      world.hook.result.current.mail.returnToInbox(done);
    });
    expect(world.busyShown()).toBe(true);
    expect(toastText(toasts)).toBeNull();
    await waitFor(() => {
      expect(types()).toEqual(['done', 'undone']);
    });
    act(gate.release);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(await taskStates(base)).toEqual(states);
    expect(await world.stored()).toEqual(before);
    await waitFor(() => {
      expect(world.busyShown()).toBe(false);
    });
  });
});
