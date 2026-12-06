import { fireEvent, screen } from '@testing-library/react-native';
import { startNewMail, typeInto } from '../../../../test/support/composer-driver';
import { rotateGreenMailPassword } from '../../../../test/support/greenmail-password';
import { renderApp } from '../../../../test/support/render-app';
import {
  flushSends,
  journalEntries,
  pressSend,
  queuedEntry,
} from '../../../../test/support/send-driver';
import { type Cleanups, type SendWorld, startSendWorld } from '../../../../test/support/send-world';
import { resetComposerSessions } from '../composer-sessions';
import { toastAction } from '../../../../test/support/toast-driver';

jest.setTimeout(90_000);

const SUBJECT = 'Nova ponuka';
const MAYBE_SENT =
  'Tento mail mohol už odísť. Ak ho odošleš znova, príjemca ho môže dostať dvakrát.';

describe('the duplicate warning against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const openLeftSending = async (world: SendWorld) => {
    await rotateGreenMailPassword(world.sender, 'changed-elsewhere');
    await renderApp(world.client, world.services);
    await startNewMail();
    await typeInto('Komu', world.recipient.email);
    await typeInto('Predmet', SUBJECT);
    await typeInto('Text', 'Dobry den, posielam novu ponuku.');
    await pressSend();
    const first = await queuedEntry(world.services);
    world.folder.refuseWrite = (text) => text.includes('"state":"failed"');
    await flushSends(world.services);
    await screen.findByText(/^Odoslanie zlyhalo: /);
    world.folder.refuseWrite = null;
    await fireEvent.press(toastAction('Otvoriť'));
    await screen.findByRole('header', { name: 'Nový mail' });
    return first;
  };

  it('warns and keeps the Message-ID when an entry was left sending', async () => {
    const world = await startSendWorld(cleanups);

    const first = await openLeftSending(world);

    expect(await screen.findByText(MAYBE_SENT)).toBeTruthy();
    expect(await journalEntries(world.services)).toEqual([
      expect.objectContaining({
        state: 'reopened',
        earlierUncertain: [first?.messageIdHeader],
        uncertainSeen: true,
      }),
    ]);
  });

  it('keeps the duplicate warning next to later notices', async () => {
    const world = await startSendWorld(cleanups);
    await openLeftSending(world);
    world.folder.makeReadOnly();

    await typeInto('Text', 'Upraveny text');
    expect(
      await screen.findByText(
        'Mail sa nepodarilo uložiť. Ak zavrieš aplikáciu, zmeny v ňom stratíš.',
        {},
        { timeout: 3_000 },
      ),
    ).toBeTruthy();
    expect(screen.getByText(MAYBE_SENT)).toBeTruthy();
    await pressSend();

    expect(
      await screen.findByText('Mail sa nepodarilo pripraviť na odoslanie. Skús to znova.'),
    ).toBeTruthy();
    expect(screen.getByText(MAYBE_SENT)).toBeTruthy();
  });
});
