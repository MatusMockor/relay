import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { z } from 'zod';
import {
  leaveAccounts,
  removeAccountOnScreen,
  removeThroughPicker,
} from '../../../../test/support/account-removal-driver';
import { type Cleanups, SYNC_TIMEOUT } from '../../../../test/support/accounts-world';
import { navigateInAct } from '../../../../test/support/composer-driver';
import { findRowFor, queryRowFor } from '../../../../test/support/inbox-driver';
import { cachedThreadAccounts, LIST_CHANNEL } from '../../../../test/support/removal-race-driver';
import { renderApp } from '../../../../test/support/render-app';
import { rootNavigation } from '../../../navigation/root-navigation';
import { THREAD_REMOVED } from '../removal-texts';
import { threadIn } from '../../../../test/support/send-driver';
import {
  A_SUBJECT,
  B_SUBJECT,
  runCleanups,
  startTwoAccounts,
} from '../../../../test/support/two-accounts';

const ACTION_CHANNEL = 'local.threads.action';
const DETAIL_CHANNEL = 'local.threads.get';

const DoneInputSchema = z.object({ action: z.object({ type: z.literal('done') }) });

const isDone = (input: unknown): boolean => DoneInputSchema.safeParse(input).success;

jest.setTimeout(90_000);

describe('a mail action that fails after its account is removed against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    await runCleanups(cleanups);
  });

  it('keeps the rolled back rows and detail of the removed account hidden', async () => {
    const world = await startTwoAccounts(cleanups);
    const { second, session } = world;
    expect(second).not.toBeNull();
    const thread = await threadIn(session.core, 'inbox', B_SUBJECT);
    expect(thread).toBeDefined();
    if (second === null || thread === undefined) {
      return;
    }
    const queryClient = await renderApp(session.client, session.services);
    await fireEvent.press(await findRowFor(B_SUBJECT, SYNC_TIMEOUT));
    await screen.findByRole('header', { name: B_SUBJECT });
    const held = session.tap.holdRequest(ACTION_CHANNEL, isDone);
    await fireEvent.press(await screen.findByRole('button', { name: 'Hotovo' }));
    await held.reached;
    await findRowFor(A_SUBJECT);
    session.tap.refuse(LIST_CHANNEL);
    session.tap.refuse(DETAIL_CHANNEL);
    await removeThroughPicker(world.secondMailbox.email);
    await leaveAccounts();

    held.release();

    await waitFor(() => {
      expect(cachedThreadAccounts(queryClient)).toContain(second.id);
    }, SYNC_TIMEOUT);
    expect(queryRowFor(B_SUBJECT)).toBeNull();
    expect(queryRowFor(A_SUBJECT)).not.toBeNull();
    await navigateInAct(() => {
      rootNavigation.navigate('Thread', { threadId: thread.id });
    });
    expect(screen.queryByText('Boris píše.')).toBeNull();
    expect(await screen.findByText(THREAD_REMOVED)).toBeTruthy();
  });

  it('shows a thread read that the removal dropped as gone, without a retry', async () => {
    const world = await startTwoAccounts(cleanups);
    const { session } = world;
    await renderApp(session.client, session.services);
    const held = session.tap.holdReply(DETAIL_CHANNEL);
    await fireEvent.press(await findRowFor(B_SUBJECT, SYNC_TIMEOUT));
    await held.reached;
    await navigateInAct(() => {
      rootNavigation.navigate('Accounts');
    });
    await removeAccountOnScreen(world.secondMailbox.email);
    await leaveAccounts();

    held.release();

    expect(await screen.findByText(THREAD_REMOVED, {}, SYNC_TIMEOUT)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Skúsiť znova' })).toBeNull();
    expect(screen.queryByText('Boris píše.')).toBeNull();
  });
});
