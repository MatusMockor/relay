import { remindPresets } from '@relay/client';
import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { hold } from '../support/action-gates';
import { taskStates } from '../support/task-completion-client';
import { openThread } from '../support/task-completion-thread';
import { expectFinished, toastTexts, undo } from '../support/task-completion-toasts';
import { renderCompletion, without } from '../support/task-completion-world';

const LATER = new Date(2026, 11, 1, 8);

describe('a thread opened in Úlohy', () => {
  it.each(['tasks', 'mail'] as const)(
    'offers no action while the thread opened from %s is being completed',
    async (origin) => {
      const gate = hold();
      const world = await renderCompletion({
        onUpdate: async () => {
          await gate.released;
          await Promise.reject(new Error('Server neodpovedá'));
        },
      });
      const { queryClient, toasts, types, updates } = world;
      const first = await openThread(world);
      await expectFinished(queryClient, ['markRead']);
      first.close();
      world.check();
      const again = await openThread(world);
      expect(world.busyShown()).toBe(true);
      act(() => {
        world.hook.result.current.mail.done(again.thread());
        world.hook.result.current.mail.remind(again.thread(), LATER);
      });
      expect(toastTexts(toasts)).toEqual(['Hotovo']);
      act(gate.release);
      await waitFor(() => {
        expect(toastTexts(toasts)).toContain('Server neodpovedá');
      });
      await waitFor(() => {
        expect(world.busyShown()).toBe(false);
      });
      expect(again.actions(origin)).toEqual(['done', 'remind', 'trash', 'reply']);
      expect(again.thread().state).toBe('inbox');
      again.close();
      expect(types()).toEqual(['markRead']);
      expect(updates.length).toBeGreaterThan(1);
    },
  );

  it('ignores Hotovo that comes just after another completion started', async () => {
    const gate = hold();
    const world = await renderCompletion({ onUpdate: () => gate.released });
    const { queryClient, updates } = world;
    const row = world.rowOf();
    const opened = await openThread(world);
    await expectFinished(queryClient, ['markRead']);
    act(() => {
      world.hook.result.current.complete(row);
      world.hook.result.current.complete(opened.thread());
    });
    act(gate.release);
    await expectFinished(queryClient, ['markRead', 'done']);
    expect(updates).toHaveLength(2);
  });

  it('keeps the other actions unchanged', async () => {
    const world = await renderCompletion();
    const { base, queryClient, items, thread, toasts, updates, types } = world;
    const states = await taskStates(base);
    const [preset] = remindPresets(new Date());
    const opened = await openThread(world);
    await expectFinished(queryClient, ['markRead']);
    act(() => {
      world.hook.result.current.mail.remind(opened.thread(), preset?.date ?? new Date());
    });
    opened.close();
    await expectFinished(queryClient, ['markRead', 'remind']);
    await world.expectShown(without(items, thread));
    undo(toasts);
    await expectFinished(queryClient, ['markRead', 'remind', 'cancelReminder']);
    await world.expectShown(items);
    expect(await taskStates(base)).toEqual(states);
    expect(updates).toEqual([]);
    expect(types()).toEqual(['markRead', 'remind', 'cancelReminder']);
  });
});
