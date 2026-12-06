import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { z } from 'zod';
import { typeInto } from '../../../../test/support/composer-driver';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';
import {
  flushSends,
  journalEntries,
  openReplyTo,
  pressSend,
  queuedEntry,
  threadIn,
} from '../../../../test/support/send-driver';
import { type Cleanups, startSendWorld, SYNC_TIMEOUT } from '../../../../test/support/send-world';
import { findToastAction } from '../../../../test/support/toast-driver';
import { resetComposerSessions } from '../composer-sessions';

const QUESTION = 'Otazka k ponuke';

const ActionInputSchema = z.object({ action: z.object({ type: z.string() }) });

const actionTypeOf = (input: unknown): string => ActionInputSchema.parse(input).action.type;

jest.setTimeout(60_000);

describe('a reply after a mail action against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('archives the replied thread once without rewriting its own journal entry', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    await renderApp(world.client, world.services);
    await fireEvent.press(await findRowFor(QUESTION, SYNC_TIMEOUT));
    await fireEvent.press(await screen.findByRole('button', { name: 'Hotovo' }));
    await fireEvent.press(await findToastAction('Späť'));
    await waitFor(() => {
      expect(world.tap.calls('local.threads.action').map(actionTypeOf)).toContain('undone');
    }, SYNC_TIMEOUT);
    await openReplyTo(QUESTION);
    await typeInto('Text', 'Posielam ponuku.');
    await pressSend();
    await queuedEntry(world.services);
    const ownRewrites: string[] = [];
    world.folder.refuseWrite = (text) => {
      if (!text.includes('"actedAfter":true')) {
        return false;
      }
      ownRewrites.push(text);
      return true;
    };
    const archives = world.tap.calls('local.threads.action').length;

    await flushSends(world.services);

    expect(await screen.findByText('Mail odoslaný')).toBeTruthy();
    await waitFor(async () => {
      expect(await threadIn(world.client, 'archive', QUESTION)).toBeDefined();
      expect(await journalEntries(world.services)).toEqual([]);
    }, SYNC_TIMEOUT);
    expect(ownRewrites).toEqual([]);
    expect(world.tap.calls('local.threads.action').slice(archives)).toEqual([
      expect.objectContaining({ action: { type: 'archive' } }),
    ]);
  });
});
