import { STARTTLS_CERT_PEM, STARTTLS_KEY_PEM } from '@relay/react-native-node/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  type LostReplySmtpServer,
  startLostReplySmtpServer,
} from '../../../../../../packages/mail-core/test/support/lost-reply-smtp-server';
import {
  fullName,
  senderButton,
  startNewMail,
  typeInto,
} from '../../../../test/support/composer-driver';
import {
  BODY,
  launchApp,
  MAYBE_SENT,
  relaunch,
  resumeApp,
  seedEntry,
  SUBJECT,
} from '../../../../test/support/recovery-driver';
import {
  flushSends,
  journalEntries,
  pressSend,
  pressUndo,
  queuedEntry,
  textValue,
  unsentRow,
  waitForMails,
} from '../../../../test/support/send-driver';
import {
  type AppProcess,
  type Cleanups,
  accountBody,
  type SendWorld,
  startSendWorld,
} from '../../../../test/support/send-world';
import { resetComposerSessions } from '../composer-sessions';

jest.setTimeout(90_000);

describe('keeping interrupted mail recoverable against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const writeAndSend = async (world: SendWorld): Promise<AppProcess> => {
    const app = await launchApp(world);
    await startNewMail();
    await typeInto('Komu', `${world.recipient.email}, `);
    await typeInto('Predmet', SUBJECT);
    await typeInto('Text', BODY);
    await pressSend();
    await queuedEntry(app.services);
    return app;
  };

  const sendOpened = async (world: SendWorld, app: AppProcess): Promise<void> => {
    await pressSend();
    await queuedEntry(app.services);
    await flushSends(app.services);
    expect(await waitForMails(world.recipient, 1)).toHaveLength(1);
  };

  it('recovers unfinished recipient text after a kill', async () => {
    const world = await startSendWorld(cleanups);
    const app = await writeAndSend(world);
    await pressUndo();
    await screen.findByRole('header', { name: 'Nový mail' });

    await typeInto('Komu', 'jana@');
    await waitFor(async () => {
      expect((await journalEntries(app.services))[0]?.recipientText).toBe('jana@');
    });
    await relaunch(world, app);

    await fireEvent.press(await unsentRow(SUBJECT));
    await screen.findByRole('header', { name: 'Nový mail' });
    expect(textValue('Komu')).toBe('jana@');
    expect(screen.getByLabelText(`Odstrániť ${world.recipient.email}`)).toBeTruthy();
  });

  it('journals a sender changed in a reopened composer', async () => {
    const world = await startSendWorld(cleanups);
    const other = await world.core.createAccount(accountBody(world.recipient));
    const app = await writeAndSend(world);
    await pressUndo();
    await screen.findByRole('header', { name: 'Nový mail' });

    await fireEvent.press(senderButton(world.account));
    await fireEvent.press(await screen.findByRole('button', { name: fullName(other) }));

    await waitFor(async () => {
      expect((await journalEntries(app.services))[0]?.draft.accountId).toBe(other.id);
    });
  });

  it('recovers the edited text after a kill once the debounce has passed', async () => {
    const world = await startSendWorld(cleanups);
    const app = await writeAndSend(world);
    await pressUndo();
    await screen.findByRole('header', { name: 'Nový mail' });

    await typeInto('Text', 'Upraveny text ponuky');
    await waitFor(async () => {
      expect((await journalEntries(app.services))[0]?.draft.body).toBe('Upraveny text ponuky');
    });
    await relaunch(world, app);

    await fireEvent.press(await unsentRow(SUBJECT));
    await screen.findByRole('header', { name: 'Nový mail' });
    expect(textValue('Text')).toBe('Upraveny text ponuky');
  });

  it('keeps the text after a kill right after Späť', async () => {
    const world = await startSendWorld(cleanups);
    await seedEntry(world, { state: 'reopened' });
    const app = await launchApp(world);

    await fireEvent.press(await unsentRow(SUBJECT));

    await screen.findByRole('header', { name: 'Nový mail' });
    expect(textValue('Text')).toBe(BODY);
    await sendOpened(world, app);
  });

  it('offers an unsent mail after a kill during the undo window', async () => {
    const world = await startSendWorld(cleanups);
    await seedEntry(world, { state: 'pending' });
    const app = await launchApp(world);

    await fireEvent.press(await unsentRow(SUBJECT));

    await screen.findByRole('header', { name: 'Nový mail' });
    expect(screen.queryByText(MAYBE_SENT)).toBeNull();
    await sendOpened(world, app);
  });

  it('marks a send uncertain when the final SMTP reply is lost', async () => {
    const tls = { cert: STARTTLS_CERT_PEM, key: STARTTLS_KEY_PEM };
    const lostReply: LostReplySmtpServer = await startLostReplySmtpServer({ tls });
    cleanups.push(() => lostReply.close());
    const pin = { port: lostReply.port, certificatePem: STARTTLS_CERT_PEM };
    const world = await startSendWorld(cleanups, [], [pin]);
    const smtp = { host: '127.0.0.1', port: lostReply.port, secure: true };
    await world.core.updateAccount(world.account.id, {
      settings: { ...world.account.settings, smtp },
    });
    const app = await writeAndSend(world);

    await flushSends(app.services);

    expect(await screen.findAllByText('Mail možno neodišiel')).not.toHaveLength(0);
    expect((await journalEntries(app.services)).map(({ state }) => state)).toEqual(['uncertain']);
    await resumeApp();
    await waitFor(() => {
      expect(app.services.sends.checks.snapshot().size).toBe(1);
    });
    expect(lostReply.accepted()).toBe(1);
  });

  it('checks a send whose core reply was lost after SMTP succeeded', async () => {
    const world = await startSendWorld(cleanups);
    const app = await writeAndSend(world);
    const dropped = world.tap.dropReply('local.send');

    void app.services.sendQueue.flushAll();
    await dropped;

    expect((await journalEntries(app.services)).map(({ state }) => state)).toEqual(['sending']);
    await waitForMails(world.recipient, 1);
    const next = await relaunch(world, app);
    expect(await screen.findByText(`Mail bol odoslaný: ${SUBJECT}`)).toBeTruthy();
    await waitFor(async () => {
      expect(await journalEntries(next.services)).toEqual([]);
    });
  });
});
