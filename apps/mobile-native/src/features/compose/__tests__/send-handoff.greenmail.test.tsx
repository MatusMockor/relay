import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { startNewMail, typeInto } from '../../../../test/support/composer-driver';
import { receivedMails } from '../../../../test/support/greenmail-received';
import { renderApp } from '../../../../test/support/render-app';
import {
  flushSends,
  journalEntries,
  pressSend,
  queuedEntry,
  unsentRow,
  waitForMails,
} from '../../../../test/support/send-driver';
import {
  type AppProcess,
  type Cleanups,
  newAppProcess,
  type SendWorld,
  startSendWorld,
} from '../../../../test/support/send-world';
import type { AppServices } from '../../../app/app-services';
import { resetComposerSessions } from '../composer-sessions';
import { CONFIRMED_TITLE, RETRY_LABEL, UNCERTAIN_CARD } from '../send-texts';

jest.setTimeout(90_000);

const SUBJECT = 'Nova ponuka';

const statesIn = async (services: AppServices): Promise<readonly string[]> =>
  (await journalEntries(services)).map(({ state }) => state);

describe('handing a send to the core against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const queueNewMail = async (world: SendWorld, app: AppProcess): Promise<string> => {
    await renderApp(app.client, app.services);
    await startNewMail();
    await typeInto('Komu', world.recipient.email);
    await typeInto('Predmet', SUBJECT);
    await typeInto('Text', 'Dobry den, posielam novu ponuku.');
    await pressSend();
    return (await queuedEntry(app.services))?.id ?? '';
  };

  const missDeadline = async (app: AppProcess, reached: Promise<void>): Promise<void> => {
    const { background } = app.services.sends;
    const flush = background.flushWithin(50);
    await reached;
    expect(await flush).toBe('expired');
    background.release();
  };

  it('does not send when the deadline passes during the account check', async () => {
    const world = await startSendWorld(cleanups);
    const id = await queueNewMail(world, world);
    const held = world.tap.holdRequest('local.accounts.list');

    await missDeadline(world, held.reached);
    held.release();

    const missed = `The send ${id} was not handed to the core (background deadline) and is pending again`;
    await waitFor(() => {
      expect(world.logs).toContain(missed);
    });
    expect(world.tap.calls('local.send')).toEqual([]);
    expect(await statesIn(world.services)).toEqual(['pending']);
    expect(await screen.findByText('Odosielam mail...')).toBeTruthy();
    world.services.sends.background.resume();
    await flushSends(world.services);
    expect(await waitForMails(world.recipient, 1)).toHaveLength(1);
  });

  it('never sends after the watchdog gave up on the account check', async () => {
    const world = await startSendWorld(cleanups);
    const app = newAppProcess(world.core, world.folder, world.logs, { sendWatchdogMs: 200 });
    const id = await queueNewMail(world, app);
    const held = world.tap.holdRequest('local.accounts.list');

    await flushSends(app.services);
    await held.reached;
    held.release();

    expect(world.logs).toContain(
      `The send ${id} was not handed to the core (no answer to the account check) and is pending again`,
    );
    await waitFor(async () => {
      expect(await world.core.listAccounts()).toHaveLength(1);
    });
    expect(world.tap.calls('local.send')).toEqual([]);
    expect(await statesIn(app.services)).toEqual(['pending']);
    expect(app.services.sends.active.snapshot().size).toBe(0);
    expect(await unsentRow(SUBJECT)).toBeTruthy();
  });

  it('records a late confirmed reply on the attempt the watchdog released', async () => {
    const world = await startSendWorld(cleanups);
    const app = newAppProcess(world.core, world.folder, world.logs, { sendWatchdogMs: 200 });
    await queueNewMail(world, app);
    const held = world.tap.holdReply('local.send');

    await flushSends(app.services);
    await held.reached;
    expect(await statesIn(app.services)).toEqual(['uncertain']);
    held.release();

    expect(await screen.findByText(`Mail bol odoslaný: ${SUBJECT}`)).toBeTruthy();
    await waitFor(async () => {
      expect(await journalEntries(app.services)).toEqual([]);
    });
    expect(await receivedMails(world.recipient)).toHaveLength(1);
  });

  it('keeps a late confirmed reply as sent when it cannot be written', async () => {
    const world = await startSendWorld(cleanups);
    const app = newAppProcess(world.core, world.folder, world.logs, { sendWatchdogMs: 200 });
    const id = await queueNewMail(world, app);
    const held = world.tap.holdReply('local.send');

    await flushSends(app.services);
    await held.reached;
    expect(await screen.findAllByText(UNCERTAIN_CARD)).not.toEqual([]);
    world.folder.refuseWrite = (text) => text.includes('"state":"delivered"');
    held.release();

    const retry = await screen.findByRole('button', {
      name: `${CONFIRMED_TITLE}, ${SUBJECT}, ${RETRY_LABEL}`,
    });
    expect(screen.queryByText(UNCERTAIN_CARD)).toBeNull();
    expect(screen.queryByRole('button', { name: `${CONFIRMED_TITLE}, ${SUBJECT}, Otvoriť` })).toBe(
      null,
    );
    expect(world.logs).not.toContain(
      `The late reply for ${id} no longer matches its journal entry`,
    );
    expect(await statesIn(app.services)).toEqual(['uncertain']);
    world.folder.refuseWrite = null;
    await fireEvent.press(retry);

    await waitFor(async () => {
      expect(await journalEntries(app.services)).toEqual([]);
    });
    expect(world.tap.calls('local.send.lookup')).toEqual([]);
    expect(await receivedMails(world.recipient)).toHaveLength(1);
  });

  it('leaves a reopened attempt alone when its late reply arrives', async () => {
    const world = await startSendWorld(cleanups);
    const app = newAppProcess(world.core, world.folder, world.logs, { sendWatchdogMs: 200 });
    const id = await queueNewMail(world, app);
    const held = world.tap.holdReply('local.send');

    await flushSends(app.services);
    await held.reached;
    await app.services.sends.journal.transition(id, 'reopened');
    held.release();

    await waitFor(() => {
      expect(world.logs).toContain(`The late reply for ${id} no longer matches its journal entry`);
    });
    expect(await statesIn(app.services)).toEqual(['reopened']);
  });

  it('shows a send it could not put back as pending as unverifiable', async () => {
    const world = await startSendWorld(cleanups);
    await queueNewMail(world, world);
    const held = world.folder.holdWrites();

    await missDeadline(world, held.reached);
    world.folder.refuseWrite = (text) => text.includes('"state":"pending"');
    held.release();

    expect(await screen.findByText('Stav mailu sa nedá overiť')).toBeTruthy();
    expect(await statesIn(world.services)).toEqual(['sending']);
    expect(world.services.sends.active.snapshot().size).toBe(0);
    expect(world.tap.calls('local.send')).toEqual([]);
    expect(screen.queryByText('Odosielam mail...')).toBeNull();
  });
});
