import { describeWhen, remindPresets } from '@relay/client';
import { cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { disposeActionClients, expectFinished } from '../support/mail-actions-client';
import { LATER, mailActionsWorld, NOW, resetToastStores } from '../support/mail-actions-hook';

afterEach(() => {
  cleanup();
  resetToastStores();
  disposeActionClients();
});

describe('undoing a mail action', () => {
  it('keeps working after its component unmounts', async () => {
    const { run, undo, types, stored, first, unmount, queryClient } = mailActionsWorld();
    const thread = await first('inbox', true);
    run(({ done }) => {
      done(thread);
    });
    unmount();
    undo();
    await waitFor(() => {
      expect(types()).toEqual(['done', 'undone', 'markUnread']);
    });
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(await stored(thread)).toMatchObject({ state: 'inbox', unread: true });
  });

  it.each(['done', 'archive', 'reminders'] as const)(
    'returns a thread from %s to the inbox and back',
    async (view) => {
      const { base, run, undo, latestToast, stored, first } = mailActionsWorld();
      const inbox = await first('inbox');
      await base.applyThreadAction(
        inbox.id,
        view === 'reminders'
          ? { type: 'remind', at: LATER.toISOString() }
          : { type: view === 'done' ? 'done' : 'archive' },
      );
      const before = await stored(inbox);
      expect(before.state).not.toBe('inbox');
      run(({ returnToInbox }) => {
        returnToInbox(before);
      });
      expect(latestToast()?.message).toBe('Vrátené do Doručenej pošty');
      await waitFor(async () => {
        expect((await stored(inbox)).state).toBe('inbox');
      });
      undo();
      await waitFor(async () => {
        expect(await stored(inbox)).toEqual(before);
      });
    },
  );

  it('cancels a picked reminder on Späť and restores unread', async () => {
    const { base, run, undo, calls, types, latestToast, stored, first, queryClient } =
      mailActionsWorld();
    const thread = await first('inbox', true);
    const preset = remindPresets(NOW)[1];
    expect(preset).toBeDefined();
    const at = preset?.date ?? NOW;
    run(({ remind }) => {
      remind(thread, at);
    });
    expect(latestToast()?.message).toBe(`Pripomenie sa ${describeWhen(at, NOW).phrase}`);
    await expectFinished(queryClient, ['remind']);
    expect(calls).toEqual([
      { threadId: thread.id, action: { type: 'remind', at: at.toISOString() } },
    ]);
    expect((await base.listThreads({ view: 'reminders' })).items).toContainEqual(
      expect.objectContaining({ id: thread.id, remindAt: at.toISOString() }),
    );
    undo();
    await expectFinished(queryClient, ['remind', 'cancelReminder', 'markUnread']);
    expect(types()).toEqual(['remind', 'cancelReminder', 'markUnread']);
    expect(await stored(thread)).toMatchObject({ state: 'inbox', unread: true });
  });

  it('moves a thread to Trash and restores it unread on Späť', async () => {
    const { run, undo, types, latestToast, stored, first, queryClient } = mailActionsWorld();
    const thread = await first('inbox', true);
    run(({ trash }) => {
      trash(thread);
    });
    expect(latestToast()?.message).toBe('Presunuté do koša');
    await expectFinished(queryClient, ['trash']);
    expect(await stored(thread)).toMatchObject({ state: 'trash', unread: false });
    undo();
    await expectFinished(queryClient, ['trash', 'undoTrash', 'markUnread']);
    expect(types()).toEqual(['trash', 'undoTrash', 'markUnread']);
    expect(await stored(thread)).toMatchObject({ state: 'inbox', unread: true });
  });
});
