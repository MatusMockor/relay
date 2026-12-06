import { fireEvent, screen, waitFor } from '@testing-library/react-native';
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
  queuedEntry,
  waitForMails,
} from '../../../../test/support/send-driver';
import { type Cleanups, type SendWorld, startSendWorld } from '../../../../test/support/send-world';
import { resetComposerSessions } from '../composer-sessions';

jest.setTimeout(90_000);

describe('a send prepared while the discard question is open against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    jest.restoreAllMocks();
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const askToDiscardDuringPreparation = async (world: SendWorld) => {
    const alert = spyOnAlert();
    await renderApp(world.client, world.services);
    await startNewMail();
    await typeInto('Komu', world.recipient.email);
    await typeInto('Predmet', 'Nova ponuka');
    await typeInto('Text', 'Dobry den, posielam novu ponuku.');
    const held = world.folder.holdWrites();
    await pressSend();
    await held.reached;
    await fireEvent.press(screen.getByRole('button', { name: 'Zrušiť' }));
    held.release();
    await waitFor(async () => {
      expect((await journalEntries(world.services)).map(({ state }) => state)).toEqual(['pending']);
    });
    expect(screen.queryByText('Odosielam mail...')).toBeNull();
    expect(screen.getByRole('header', { name: 'Nový mail' })).toBeTruthy();
    return alert;
  };

  it('retires the prepared send when the discard is confirmed', async () => {
    const world = await startSendWorld(cleanups);
    const alert = await askToDiscardDuringPreparation(world);

    await pressAlertButton(alert, 'Zahodiť');

    await waitFor(async () => {
      expect(await journalEntries(world.services)).toEqual([]);
    });
    expect(world.services.sends.active.snapshot().size).toBe(0);
    await flushSends(world.services);
    expect(screen.queryByText('Odosielam mail...')).toBeNull();
    await waitFor(() => {
      expect(currentRouteName()).toBe('Inbox');
    });
    expect(await receivedMails(world.recipient)).toEqual([]);
  });

  it('sends the prepared mail when the user keeps writing', async () => {
    const world = await startSendWorld(cleanups);
    const alert = await askToDiscardDuringPreparation(world);

    await pressAlertButton(alert, 'Pokračovať v písaní');

    expect((await queuedEntry(world.services))?.state).toBe('pending');
    await flushSends(world.services);
    expect(await waitForMails(world.recipient, 1)).toHaveLength(1);
  });
});
