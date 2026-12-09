import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { failingOn, hold } from '../support/action-gates';
import { disposeActionClients, expectFinished } from '../support/mail-actions-client';
import { LATER, mailActionsWorld, resetToastStores } from '../support/mail-actions-hook';

afterEach(() => {
  cleanup();
  resetToastStores();
  disposeActionClients();
});

describe('a mail action that fails late', () => {
  it('keeps the newer card when an older action of the thread fails late', async () => {
    const gate = hold();
    const { run, types, toasts, stored, first, queryClient } = mailActionsWorld({
      intercept: async (action) => {
        if (action.type !== 'remind') {
          return;
        }
        await gate.released;
        await failingOn('remind', 'Server neodpovedá')(action);
      },
    });
    const messages = (): string[] => toasts.toasts().map(({ message }) => message);
    const thread = await first('inbox', false);
    run(({ remind }) => {
      remind(thread, LATER);
    });
    run(({ done }) => {
      done(thread);
    });
    expect(messages()).toEqual(['Hotovo']);
    act(gate.release);
    await waitFor(() => {
      expect(messages()).toEqual(['Hotovo', 'Server neodpovedá']);
    });
    await expectFinished(queryClient, ['remind', 'done']);
    expect(toasts.toasts()[0]?.action?.label).toBe('Späť');
    expect((await stored(thread)).state).toBe('done');
    act(() => {
      toasts.runAction(toasts.toasts()[0]?.id ?? 0);
    });
    await expectFinished(queryClient, ['remind', 'done', 'undone']);
    expect(types()).toEqual(['remind', 'done', 'undone']);
    expect((await stored(thread)).state).toBe('inbox');
  });
});
