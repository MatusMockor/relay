import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  currentRouteName,
  pressAlertButton,
  spyOnAlert,
  stackRouteNames,
  startNewMail,
  typeInto,
} from '../../../../test/support/composer-driver';
import { receivedMails } from '../../../../test/support/greenmail-received';
import { renderApp } from '../../../../test/support/render-app';
import {
  flushSends,
  journalEntries,
  openReplyTo,
  pressSend,
  pressUndo,
  queuedEntry,
  textValue,
  threadIn,
  waitForMails,
} from '../../../../test/support/send-driver';
import { type Cleanups, startSendWorld, SYNC_TIMEOUT } from '../../../../test/support/send-world';
import { resetComposerSessions } from '../composer-sessions';

jest.setTimeout(90_000);

const QUESTION = 'Otazka k ponuke';
const REPLY_TEXT = 'Posielam ponuku v prilohe.';

describe('sending mail against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    jest.restoreAllMocks();
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const queueReply = async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    await renderApp(world.client, world.services);
    await openReplyTo(QUESTION);
    await typeInto('Text', REPLY_TEXT);
    await pressSend();
    return { world, entry: await queuedEntry(world.services) };
  };

  it('sends a reply after the undo window, archives the thread and shows it in Odoslané', async () => {
    const { world, entry } = await queueReply();
    const original = await threadIn(world.client, 'inbox', QUESTION);
    const detail = original === undefined ? null : await world.client.getThread(original.id);
    expect(entry?.state).toBe('pending');
    await waitFor(() => {
      expect(currentRouteName()).toBe('Mail');
    });

    await flushSends(world.services);

    expect(await screen.findByText('Mail odoslaný')).toBeTruthy();
    const [mail, ...others] = await waitForMails(world.recipient, 1);
    expect(others).toEqual([]);
    expect(mail?.source).toContain(REPLY_TEXT);
    expect(mail?.messageId).toBe(entry?.messageIdHeader);
    expect(mail?.inReplyTo).toBe(detail?.messages[0]?.messageIdHeader);
    await waitFor(async () => {
      expect(await threadIn(world.client, 'archive', QUESTION)).toBeDefined();
      expect(await threadIn(world.client, 'sent', QUESTION)).toBeDefined();
      expect(await threadIn(world.client, 'inbox', QUESTION)).toBeUndefined();
    }, SYNC_TIMEOUT);
    expect(currentRouteName()).toBe('Mail');
    expect(await journalEntries(world.services)).toEqual([]);
  });

  it('archives a replied thread unless a newer reminder was set', async () => {
    const { world } = await queueReply();
    const thread = await threadIn(world.client, 'inbox', QUESTION);
    if (thread === undefined) {
      expect(thread).toBeDefined();
      return;
    }
    const at = new Date(Date.now() + 86_400_000).toISOString();
    await world.client.applyThreadAction(thread.id, { type: 'remind', at });

    await flushSends(world.services);

    expect(await screen.findByText('Mail odoslaný')).toBeTruthy();
    await waitForMails(world.recipient, 1);
    expect(await threadIn(world.client, 'reminders', QUESTION)).toBeDefined();
    expect(await threadIn(world.client, 'archive', QUESTION)).toBeUndefined();
    expect(await journalEntries(world.services)).toEqual([]);
  });

  it('restores the text on Späť and sends nothing', async () => {
    const alert = spyOnAlert();
    const { world, entry } = await queueReply();

    await pressUndo();

    expect(await screen.findByRole('header', { name: 'Odpoveď' })).toBeTruthy();
    expect(textValue('Text')).toBe(REPLY_TEXT);
    expect(stackRouteNames()).toEqual(['Main', 'Thread', 'Compose']);
    expect(await journalEntries(world.services)).toEqual([
      expect.objectContaining({ id: entry?.id, state: 'reopened' }),
    ]);
    await flushSends(world.services);
    expect(await receivedMails(world.recipient)).toEqual([]);

    await fireEvent.press(screen.getByRole('button', { name: 'Zrušiť' }));
    await pressAlertButton(alert, 'Zahodiť');
    await waitFor(async () => {
      expect(await journalEntries(world.services)).toEqual([]);
    });
  });

  it('sends again from the reopened composer as a new attempt', async () => {
    const { world, entry: first } = await queueReply();
    await pressUndo();
    await screen.findByRole('header', { name: 'Odpoveď' });

    await pressSend();
    const second = await queuedEntry(world.services);
    await flushSends(world.services);

    expect(second?.id).toBe(first?.id);
    expect(second?.messageIdHeader).not.toBe(first?.messageIdHeader);
    const [mail, ...others] = await waitForMails(world.recipient, 1);
    expect(others).toEqual([]);
    expect(mail?.messageId).toBe(second?.messageIdHeader);
    await waitFor(async () => {
      expect(await journalEntries(world.services)).toEqual([]);
    });
  });

  it('sends new mail without archiving anything', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    await renderApp(world.client, world.services);
    await startNewMail();
    await typeInto('Komu', world.recipient.email);
    await typeInto('Predmet', 'Nova ponuka');
    await typeInto('Text', 'Dobry den, posielam novu ponuku.');

    await pressSend();
    const entry = await queuedEntry(world.services);
    await flushSends(world.services);

    expect(entry?.replied).toBeNull();
    const [mail] = await waitForMails(world.recipient, 1);
    expect(mail?.subject).toBe('Nova ponuka');
    expect(await threadIn(world.client, 'inbox', QUESTION)).toBeDefined();
    await waitFor(async () => {
      expect(await journalEntries(world.services)).toEqual([]);
    });
  });

  it('sends new mail without a subject once it is confirmed', async () => {
    const alert = spyOnAlert();
    const world = await startSendWorld(cleanups, [QUESTION]);
    await renderApp(world.client, world.services);
    await startNewMail();
    await typeInto('Komu', world.recipient.email);
    await typeInto('Text', 'Dobry den, posielam ponuku.');

    await pressSend();
    expect(currentRouteName()).toBe('Compose');
    await pressAlertButton(alert, 'Odoslať');
    await queuedEntry(world.services);
    await flushSends(world.services);

    const [mail] = await waitForMails(world.recipient, 1);
    expect(mail?.subject ?? '').toBe('');
    expect(mail?.source).toContain('posielam ponuku');
    await waitFor(async () => {
      expect(await journalEntries(world.services)).toEqual([]);
    });
  });

  it('sends once on a double tap', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    await renderApp(world.client, world.services);
    await openReplyTo(QUESTION);
    await typeInto('Text', REPLY_TEXT);
    const send = screen.getByRole('button', { name: 'Odoslať' });

    await Promise.all([fireEvent.press(send), fireEvent.press(send)]);
    await queuedEntry(world.services);
    await flushSends(world.services);

    await waitForMails(world.recipient, 1);
    expect(await journalEntries(world.services)).toEqual([]);
    expect(await receivedMails(world.recipient)).toHaveLength(1);
  });
});
