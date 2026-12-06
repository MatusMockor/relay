import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { fullName } from '../../../../test/support/composer-driver';
import {
  launchApp,
  MAYBE_SENT,
  maybeSentRow,
  newMessageId,
  relaunch,
  rowButton,
  seedEntry,
  draftFor,
} from '../../../../test/support/recovery-driver';
import { accountBody, type Cleanups, startSendWorld } from '../../../../test/support/send-world';
import {
  flushSends,
  journalEntries,
  pressSend,
  queuedEntry,
  waitForMails,
} from '../../../../test/support/send-driver';
import { appendToSent } from '../../../../test/support/sent-folder';
import { resetComposerSessions } from '../composer-sessions';
import { JournaledSendSchema } from '../journaled-send';

jest.setTimeout(90_000);

const UNKNOWN = 'Stav mailu sa nedá overiť';
const RESOLVED = 'Mail bol odoslaný: Nova ponuka';

describe('recovering interrupted sends by Message-ID against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('resolves an interrupted send found in Odoslané', async () => {
    const world = await startSendWorld(cleanups);
    const entry = await seedEntry(world, { state: 'sending' });
    await appendToSent(world, entry.messageIdHeader);

    const app = await launchApp(world);

    expect(await screen.findByText(RESOLVED)).toBeTruthy();
    await waitFor(async () => {
      expect(await journalEntries(app.services)).toEqual([]);
    });
  });

  it('checks an entry right after a quick relaunch', async () => {
    const world = await startSendWorld(cleanups);
    const oneSecondAgo = () => new Date(Date.now() - 1_000);
    const entry = await seedEntry(world, { state: 'sending' }, oneSecondAgo);
    await appendToSent(world, entry.messageIdHeader);

    await launchApp(world);

    expect(await screen.findByText(RESOLVED)).toBeTruthy();
  });

  it('decides sent only by the current attempt Message-ID', async () => {
    const world = await startSendWorld(cleanups);
    const earlier = newMessageId(world);
    await appendToSent(world, earlier);
    const entry = await seedEntry(world, {
      state: 'sending',
      earlierUncertain: [earlier],
      uncertainSeen: true,
    });

    const app = await launchApp(world);

    await fireEvent.press(await maybeSentRow());
    expect(await screen.findByText(MAYBE_SENT)).toBeTruthy();
    expect(screen.queryByText(RESOLVED)).toBeNull();
    expect(await journalEntries(app.services)).toEqual([
      expect.objectContaining({ id: entry.id, state: 'reopened', uncertainSeen: true }),
    ]);
  });

  it('shows a send that cannot be checked', async () => {
    const world = await startSendWorld(cleanups);
    const removed = await world.core.createAccount(accountBody(world.recipient));
    await seedEntry(world, { state: 'sending', subject: 'Bez Odoslanych' });
    await seedEntry(world, {
      state: 'sending',
      subject: 'Zmazany ucet',
      draft: draftFor(world, { accountId: removed.id, subject: 'Zmazany ucet' }),
    });
    await world.core.removeAccount(removed.id);

    await launchApp(world);

    expect(await rowButton(UNKNOWN, 'Skúsiť znova', 'Bez Odoslanych')).toBeTruthy();
    expect(await rowButton(UNKNOWN, 'Otvoriť', 'Bez Odoslanych')).toBeTruthy();
    expect(await rowButton(UNKNOWN, 'Skúsiť znova', 'Zmazany ucet')).toBeTruthy();
    await fireEvent.press(await rowButton(UNKNOWN, 'Otvoriť', 'Zmazany ucet'));
    expect(await screen.findByRole('header', { name: 'Nový mail' })).toBeTruthy();
    expect(await screen.findByText(MAYBE_SENT)).toBeTruthy();
    expect(screen.getByLabelText(`Od: ${fullName(world.account)}`)).toBeTruthy();
  });

  it('warns before resending an uncertain send and sends it as a new attempt', async () => {
    const world = await startSendWorld(cleanups);
    await appendToSent(world, newMessageId(world), 'Iny mail');
    const entry = await seedEntry(world, { state: 'uncertain' });
    const app = await launchApp(world);

    await fireEvent.press(await maybeSentRow());
    expect(await screen.findByText(MAYBE_SENT)).toBeTruthy();
    await pressSend();
    const queued = await queuedEntry(app.services);
    expect(queued).toMatchObject({ id: entry.id, earlierUncertain: [entry.messageIdHeader] });
    await flushSends(app.services);

    const [mail] = await waitForMails(world.recipient, 1);
    expect(mail?.messageId).toBe(queued?.messageIdHeader);
    expect(mail?.messageId).not.toBe(entry.messageIdHeader);
    await waitFor(async () => {
      expect(await journalEntries(app.services)).toEqual([]);
    });
  });

  it('keeps the warning after a kill during the resend undo window', async () => {
    const world = await startSendWorld(cleanups);
    await seedEntry(world, {
      state: 'pending',
      earlierUncertain: [newMessageId(world)],
      uncertainSeen: true,
    });

    await launchApp(world);

    await fireEvent.press(await maybeSentRow());
    expect(await screen.findByText(MAYBE_SENT)).toBeTruthy();
    expect(screen.queryByText('Neodoslaný mail')).toBeNull();
  });

  it('keeps the warning for a send that could not be checked', async () => {
    const world = await startSendWorld(cleanups);
    const entry = await seedEntry(world, { state: 'sending' });
    const app = await launchApp(world);
    const open = await rowButton(UNKNOWN, 'Otvoriť');
    const written: string[] = [];
    world.folder.refuseWrite = (text) => {
      written.push(JournaledSendSchema.parse(JSON.parse(text)).state);
      return false;
    };

    await fireEvent.press(open);
    expect(await screen.findByText(MAYBE_SENT)).toBeTruthy();
    expect(written).toEqual(['uncertain', 'reopened']);
    expect(await journalEntries(app.services)).toEqual([
      expect.objectContaining({ earlierUncertain: [entry.messageIdHeader], uncertainSeen: true }),
    ]);
    await pressSend();
    await queuedEntry(app.services);
    world.folder.refuseWrite = null;
    await relaunch(world, app);

    await fireEvent.press(await maybeSentRow());
    expect(await screen.findByText(MAYBE_SENT)).toBeTruthy();
  });

  it('ignores a lookup answer for an attempt that was replaced', async () => {
    const world = await startSendWorld(cleanups);
    const entry = await seedEntry(world, { state: 'sending' });
    const app = await launchApp(world);
    const retry = await rowButton(UNKNOWN, 'Skúsiť znova');
    const held = world.tap.holdRequest('local.send.lookup');

    await fireEvent.press(retry);
    await held.reached;
    await fireEvent.press(await rowButton(UNKNOWN, 'Otvoriť'));
    await screen.findByText(MAYBE_SENT);
    await pressSend();
    const queued = await queuedEntry(app.services);
    await appendToSent(world, entry.messageIdHeader);
    const answers = app.services.sends.checks.snapshot();
    held.release();
    await waitFor(() => {
      expect(app.services.sends.checks.snapshot()).not.toBe(answers);
    });

    expect(await journalEntries(app.services)).toEqual([
      expect.objectContaining({
        state: 'pending',
        messageIdHeader: queued?.messageIdHeader,
        uncertainSeen: true,
      }),
    ]);
    expect(screen.queryByText(/^Mail bol odoslaný/)).toBeNull();
    await relaunch(world, app);
    expect(await maybeSentRow()).toBeTruthy();
  });
});
