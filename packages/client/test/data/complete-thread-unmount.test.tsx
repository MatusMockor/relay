import { createCompletionStore, createToastStore } from '@relay/client/mobile';
import { useCompleteThread } from '@relay/client/react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, onTestFinished } from 'vitest';
import { hold } from '../support/action-gates';
import { taskClient, taskStates, UNREAD_TASK } from '../support/task-completion-client';
import { expectFinished, toastText } from '../support/task-completion-toasts';
import { providers, testQueryClient } from '../support/task-completion-world';

describe('a completion after its component unmounts', () => {
  it('keeps its guard, completion and undo after the component unmounts', async () => {
    const gate = hold();
    const recorded = taskClient({ onUpdate: () => gate.released });
    const thread = (await recorded.base.getThread(UNREAD_TASK)).thread;
    const states = await taskStates(recorded.base);
    const queryClient = testQueryClient();
    const toasts = createToastStore();
    const deps = { toasts, completions: createCompletionStore(), now: () => new Date() };
    const wrapper = providers(queryClient, recorded.client);
    onTestFinished(() => {
      toasts.reset();
      queryClient.clear();
      recorded.base.dispose();
    });
    const first = renderHook(() => useCompleteThread(deps), { wrapper });
    act(() => {
      first.result.current(thread);
    });
    first.unmount();
    const second = renderHook(() => useCompleteThread(deps), { wrapper });
    const shown = toasts.toasts();
    expect(shown).toHaveLength(1);
    act(() => {
      second.result.current(thread);
    });
    expect(toasts.toasts()).toBe(shown);
    second.unmount();
    act(() => {
      toasts.runAction(shown[0]?.id ?? 0);
    });
    act(gate.release);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(recorded.updates.map(({ state }) => state).sort()).toEqual([
      'done',
      'done',
      'open',
      'waiting',
    ]);
    expect(await taskStates(recorded.base)).toEqual(states);
    expect((await recorded.base.getThread(thread.id)).thread).toEqual(thread);
    expect(toastText(toasts)).toBeNull();
  });
});
