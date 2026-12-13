import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  currentRouteName,
  pressAlertButton,
  spyOnAlert,
  startNewMail,
  typeInto,
} from '../../../../test/support/composer-driver';
import { receivedMails } from '../../../../test/support/greenmail-received';
import { renderApp } from '../../../../test/support/render-app';
import {
  flushSends,
  journalEntries,
  pressSend,
  pressUndo,
  queuedEntry,
  queuedEntryOnStoppedClock,
  textValue,
  waitForMails,
} from '../../../../test/support/send-driver';
import {
  type Cleanups,
  newAppProcess,
  type SendWorld,
  startSendWorld,
} from '../../../../test/support/send-world';
import type { AppServices } from '../../../app/app-services';
import { resetComposerSessions } from '../composer-sessions';

jest.setTimeout(90_000);

const SUBJECT = 'Nova ponuka';

describe('sends that race their own preparation against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const writeNewMail = async (world: SendWorld, services: AppServices = world.services) => {
    await renderApp(world.client, services);
    await startNewMail();
    await typeInto('Komu', world.recipient.email);
    await typeInto('Predmet', SUBJECT);
    await typeInto('Text', 'Dobry den, posielam novu ponuku.');
  };

  const preparationDone = async (services: AppServices): Promise<void> => {
    await waitFor(() => {
      expect(services.sends.active.snapshot().size).toBe(0);
    });
  };

  it('sends nothing when the composer is discarded while the send is prepared', async () => {
    const alert = spyOnAlert();
    const world = await startSendWorld(cleanups);
    await writeNewMail(world);
    const held = world.folder.holdWrites();

    await pressSend();
    await held.reached;
    await fireEvent.press(screen.getByRole('button', { name: 'Zrušiť' }));
    await pressAlertButton(alert, 'Zahodiť');
    held.release();
    await preparationDone(world.services);
    await flushSends(world.services);

    expect(await journalEntries(world.services)).toEqual([]);
    expect(screen.queryByText('Odosielam mail...')).toBeNull();
    expect(currentRouteName()).toBe('Mail');
    expect(await receivedMails(world.recipient)).toEqual([]);
  });

  it('keeps the composer open with edits made while the send is prepared', async () => {
    const world = await startSendWorld(cleanups);
    await writeNewMail(world);
    const held = world.folder.holdWrites();

    await pressSend();
    await held.reached;
    await typeInto('Text', 'Upraveny text ponuky.');
    held.release();
    await preparationDone(world.services);

    expect(screen.getByRole('header', { name: 'Nový mail' })).toBeTruthy();
    expect(textValue('Text')).toBe('Upraveny text ponuky.');
    expect(screen.queryByText('Odosielam mail...')).toBeNull();
    expect(await journalEntries(world.services)).toEqual([]);
    await pressSend();
    expect((await queuedEntry(world.services))?.draft.body).toBe('Upraveny text ponuky.');
  });

  it('keeps saving a reopened mail edited while its resend is prepared', async () => {
    const world = await startSendWorld(cleanups);
    await writeNewMail(world);
    await pressSend();
    await pressUndo();
    await screen.findByRole('header', { name: 'Nový mail' });
    const held = world.folder.holdWrites();

    await pressSend();
    await held.reached;
    await typeInto('Text', 'Upraveny text ponuky.');
    held.release();
    await preparationDone(world.services);
    await typeInto('Text', 'Druha uprava ponuky.');
    await world.services.sends.drafts.flush();

    const entries = await journalEntries(world.services);
    expect(entries.map(({ state }) => state)).toEqual(['reopened']);
    expect(entries[0]?.draft.body).toBe('Druha uprava ponuky.');
  });

  const reopenAndResendHeld = async (world: SendWorld): Promise<() => void> => {
    await writeNewMail(world);
    await pressSend();
    await pressUndo();
    await screen.findByRole('header', { name: 'Nový mail' });
    const held = world.folder.holdWrites();
    await pressSend();
    await held.reached;
    await typeInto('Text', 'Prva uprava ponuky.');
    return held.release;
  };

  it('saves the latest edit made while the resend goes back to the composer', async () => {
    const world = await startSendWorld(cleanups);
    const release = await reopenAndResendHeld(world);

    release();
    const rollback = world.folder.holdWrites();
    await rollback.reached;
    await typeInto('Text', 'Druha uprava ponuky.');
    rollback.release();
    await preparationDone(world.services);
    await world.services.sends.drafts.flush();

    const entries = await journalEntries(world.services);
    expect(entries.map(({ state, draft }) => [state, draft.body])).toEqual([
      ['reopened', 'Druha uprava ponuky.'],
    ]);
  });

  it('warns and keeps saving when the resend cannot go back to the composer', async () => {
    const world = await startSendWorld(cleanups);
    const release = await reopenAndResendHeld(world);
    world.folder.refuseWrite = (text) => text.includes('"state":"reopened"');

    release();
    await preparationDone(world.services);

    expect(
      await screen.findByText(
        'Mail sa nepodarilo uložiť. Ak zavrieš aplikáciu, zmeny v ňom stratíš.',
      ),
    ).toBeTruthy();
    expect((await journalEntries(world.services))[0]?.state).toBe('pending');
    world.folder.refuseWrite = null;
    await typeInto('Text', 'Uprava po chybe.');
    await world.services.sends.drafts.flush();
    const entries = await journalEntries(world.services);
    expect(entries.map(({ state, draft }) => [state, draft.body])).toEqual([
      ['reopened', 'Uprava po chybe.'],
    ]);
  });

  it('waits for a send being prepared before the background flush ends', async () => {
    const world = await startSendWorld(cleanups);
    await writeNewMail(world);
    const held = world.folder.holdWrites();
    const { background } = world.services.sends;

    await pressSend();
    await held.reached;
    const flush = background.flushWithin(30_000);
    held.release();

    expect(await flush).toBe('flushed');
    expect(await journalEntries(world.services)).toEqual([]);
    expect(await waitForMails(world.recipient, 1)).toHaveLength(1);
    background.release();
    background.resume();
  });

  it('keeps a send that misses the background deadline for the next resume', async () => {
    const world = await startSendWorld(cleanups);
    await writeNewMail(world);
    await pressSend();
    const entry = await queuedEntry(world.services);
    const held = world.folder.holdWrites();
    const { background } = world.services.sends;

    const flush = background.flushWithin(50);
    await held.reached;
    expect(await flush).toBe('expired');
    background.release();
    held.release();

    const missed = `The send ${entry?.id ?? ''} was not handed to the core (background deadline) and is pending again`;
    await waitFor(() => {
      expect(world.logs).toContain(missed);
    });
    await waitFor(async () => {
      expect((await journalEntries(world.services)).map(({ state }) => state)).toEqual(['pending']);
    });
    expect(await screen.findByText('Odosielam mail...')).toBeTruthy();
    expect(await receivedMails(world.recipient)).toEqual([]);
    background.resume();
    await flushSends(world.services);
    expect(await waitForMails(world.recipient, 1)).toHaveLength(1);
    await waitFor(async () => {
      expect(await journalEntries(world.services)).toEqual([]);
    });
  });

  it('keeps the undo card while the queue waits and closes it when the commit starts', async () => {
    const world = await startSendWorld(cleanups);
    const services = { ...world.services, undoSendMs: 1 };
    await writeNewMail(world, services);
    services.sendQueue.pause();
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });

    await pressSend();
    await queuedEntryOnStoppedClock(services);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByText('Odosielam mail...')).toBeTruthy();
    jest.useRealTimers();
    services.sendQueue.resume();

    expect(await waitForMails(world.recipient, 1)).toHaveLength(1);
    expect(screen.queryByText('Odosielam mail...')).toBeNull();
  });

  it('releases a send whose reply never arrives as uncertain', async () => {
    const world = await startSendWorld(cleanups);
    const app = newAppProcess(world.core, world.folder, world.logs, { sendWatchdogMs: 200 });
    await writeNewMail({ ...world, client: app.client }, app.services);
    await pressSend();
    await queuedEntry(app.services);
    const dropped = world.tap.dropReply('local.send');

    await flushSends(app.services);
    await dropped;

    expect(await screen.findAllByText('Mail možno neodišiel')).toHaveLength(2);
    expect((await journalEntries(app.services)).map(({ state }) => state)).toEqual(['uncertain']);
    expect(app.services.sends.active.snapshot().size).toBe(0);
  });
});
