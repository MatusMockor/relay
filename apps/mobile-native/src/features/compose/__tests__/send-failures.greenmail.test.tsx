import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { startNewMail, typeInto } from '../../../../test/support/composer-driver';
import { rotateGreenMailPassword } from '../../../../test/support/greenmail-password';
import { receivedMails } from '../../../../test/support/greenmail-received';
import { renderApp } from '../../../../test/support/render-app';
import {
  flushSends,
  journalEntries,
  openReplyTo,
  pressSend,
  queuedEntry,
  textValue,
  threadIn,
  unsentRow,
  waitForMails,
} from '../../../../test/support/send-driver';
import {
  type Cleanups,
  type SendWorld,
  startSendWorld,
  SYNC_TIMEOUT,
} from '../../../../test/support/send-world';
import { resetComposerSessions } from '../composer-sessions';
import { recoveryPlan } from '../journal-recovery';

jest.setTimeout(90_000);

const QUESTION = 'Otazka k ponuke';
const SUBJECT = 'Nova ponuka';
const BODY = 'Dobry den, posielam novu ponuku.';

describe('sending mail that fails against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const writeNewMail = async (world: SendWorld) => {
    await renderApp(world.client, world.services);
    await startNewMail();
    await typeInto('Komu', world.recipient.email);
    await typeInto('Predmet', SUBJECT);
    await typeInto('Text', BODY);
  };

  it('keeps the text when sending fails', async () => {
    const world = await startSendWorld(cleanups);
    await rotateGreenMailPassword(world.sender, 'changed-elsewhere');
    await writeNewMail(world);

    await pressSend();
    await queuedEntry(world.services);
    await flushSends(world.services);

    expect(await screen.findByText(/^Odoslanie zlyhalo: /)).toBeTruthy();
    const row = await unsentRow(SUBJECT);
    expect((await journalEntries(world.services))[0]?.state).toBe('failed');
    await fireEvent.press(row);
    expect(await screen.findByRole('header', { name: 'Nový mail' })).toBeTruthy();
    expect(textValue('Text')).toBe(BODY);
  });

  it('lists a send at once when its sending write fails', async () => {
    const world = await startSendWorld(cleanups);
    await writeNewMail(world);
    await pressSend();
    await queuedEntry(world.services);
    world.folder.makeReadOnly();

    await flushSends(world.services);

    const row = await unsentRow(SUBJECT);
    expect(await receivedMails(world.recipient)).toEqual([]);
    expect((await journalEntries(world.services))[0]?.state).toBe('pending');
    await fireEvent.press(row);
    expect(await screen.findByRole('header', { name: 'Nový mail' })).toBeTruthy();
    expect(textValue('Text')).toBe(BODY);
    expect(
      await screen.findByText(
        'Mail sa nepodarilo uložiť. Ak zavrieš aplikáciu, zmeny v ňom stratíš.',
      ),
    ).toBeTruthy();
    const [entry] = await journalEntries(world.services);
    expect(entry?.state).toBe('pending');
    expect(entry?.draft.body).toBe(BODY);
  });

  it('keeps the composer open when the journal cannot be written', async () => {
    const world = await startSendWorld(cleanups);
    await writeNewMail(world);
    world.folder.makeReadOnly();

    await pressSend();

    expect(
      await screen.findByText('Mail sa nepodarilo pripraviť na odoslanie. Skús to znova.'),
    ).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Nový mail' })).toBeTruthy();
    expect(textValue('Text')).toBe(BODY);
    expect(screen.queryByText('Odosielam mail...')).toBeNull();
    await flushSends(world.services);
    expect(await receivedMails(world.recipient)).toEqual([]);
  });

  it('keeps a mail it could not send in the composer before the undo window', async () => {
    const world = await startSendWorld(cleanups);
    await writeNewMail(world);
    await typeInto('Predmet', 'x'.repeat(999));

    await pressSend();

    expect(
      await screen.findByText('Predmet je príliš dlhý. Skráť ho na najviac 998 znakov.'),
    ).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Nový mail' })).toBeTruthy();
    expect(screen.queryByText('Odosielam mail...')).toBeNull();
    expect(await journalEntries(world.services)).toEqual([]);
  });

  it('refuses to send from a removed account', async () => {
    const world = await startSendWorld(cleanups);
    await writeNewMail(world);

    await world.client.removeAccount(world.account.id);
    await pressSend();

    expect(await screen.findByText('Účet odosielateľa už nie je v aplikácii.')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Nový mail' })).toBeTruthy();
    expect(textValue('Text')).toBe(BODY);
    expect(await journalEntries(world.services)).toEqual([]);
  });

  const replyQueued = async (world: SendWorld) => {
    await renderApp(world.client, world.services);
    await openReplyTo(QUESTION);
    await typeInto('Text', 'Posielam ponuku.');
    await pressSend();
    await queuedEntry(world.services);
  };

  it('keeps a delivered send that recovery cannot mistake for unsent', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    await replyQueued(world);
    world.folder.refuseWrite = (text) => text.includes('"state":"delivered"');

    await flushSends(world.services);

    expect(await screen.findByText('Mail odoslaný')).toBeTruthy();
    await waitForMails(world.recipient, 1);
    const entries = await journalEntries(world.services);
    expect(entries.map(({ state }) => state)).toEqual(['sending']);
    const plan = recoveryPlan(entries, new Set());
    expect(plan.unsent).toEqual([]);
    expect(plan.check).toEqual(entries);
    expect(await threadIn(world.client, 'inbox', QUESTION)).toBeDefined();
    expect(world.logs.filter((line) => line.startsWith('Writing the delivered send'))).toHaveLength(
      3,
    );
  });

  it('archives the replied thread only after the delivered state is written', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    await replyQueued(world);
    let refusals = 2;
    world.folder.refuseWrite = (text) => {
      if (!text.includes('"state":"delivered"') || refusals === 0) {
        return false;
      }
      refusals -= 1;
      return true;
    };

    await flushSends(world.services);

    expect(await screen.findByText('Mail odoslaný')).toBeTruthy();
    expect(refusals).toBe(0);
    expect(await journalEntries(world.services)).toEqual([]);
    await waitFor(async () => {
      expect(await threadIn(world.client, 'archive', QUESTION)).toBeDefined();
    }, SYNC_TIMEOUT);
  });
});
