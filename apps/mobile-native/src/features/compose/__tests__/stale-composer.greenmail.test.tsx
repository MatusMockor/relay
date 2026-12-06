import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  pressAlertButton,
  spyOnAlert,
  startNewMail,
  typeInto,
} from '../../../../test/support/composer-driver';
import { receivedMails } from '../../../../test/support/greenmail-received';
import {
  earlierJournal,
  launchApp,
  resumeApp,
  SUBJECT,
} from '../../../../test/support/recovery-driver';
import {
  flushSends,
  journalEntries,
  pressSend,
  pressUndo,
  queuedEntry,
  waitForMails,
} from '../../../../test/support/send-driver';
import {
  type AppProcess,
  type Cleanups,
  type SendWorld,
  startSendWorld,
} from '../../../../test/support/send-world';
import { resetComposerSessions } from '../composer-sessions';
import type { JournaledSend } from '../journaled-send';

jest.setTimeout(90_000);

const CONFIRMED = 'Mail odišiel, ale nepodarilo sa to uložiť';
const PREPARE_FAILED = 'Mail sa nepodarilo pripraviť na odoslanie. Skús to znova.';
const STALE =
  'Stav tohto mailu sa medzitým zmenil, preto sa odtiaľto už nedá odoslať. Zruš ho a v prípade potreby napíš nový.';

describe('a composer whose journal entry changed meanwhile against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    jest.restoreAllMocks();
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
    await typeInto('Text', 'Dobry den, posielam novu ponuku.');
    await pressSend();
    await queuedEntry(app.services);
    return app;
  };

  const reopenedEntry = async (app: AppProcess): Promise<JournaledSend | undefined> => {
    await pressUndo();
    await screen.findByRole('header', { name: 'Nový mail' });
    const [entry] = await journalEntries(app.services);
    expect(entry?.state).toBe('reopened');
    return entry;
  };

  it('keeps a confirmed delivery without Otvoriť and writes it on the next resume', async () => {
    const world = await startSendWorld(cleanups);
    const app = await writeAndSend(world);
    world.folder.refuseWrite = (text) => text.includes('"state":"delivered"');

    await flushSends(app.services);

    expect(await screen.findByText('Mail odoslaný')).toBeTruthy();
    expect(
      await screen.findByRole('button', { name: `${CONFIRMED}, ${SUBJECT}, Skúsiť znova` }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: `${CONFIRMED}, ${SUBJECT}, Otvoriť` })).toBeNull();
    await waitForMails(world.recipient, 1);
    world.folder.refuseWrite = null;
    await resumeApp();

    await waitFor(async () => {
      expect(await journalEntries(app.services)).toEqual([]);
    });
    expect(world.tap.calls('local.send.lookup')).toHaveLength(0);
  });

  it('does not discard an entry that a lookup marked delivered meanwhile', async () => {
    const alert = spyOnAlert();
    const world = await startSendWorld(cleanups);
    const app = await writeAndSend(world);
    const entry = await reopenedEntry(app);
    if (entry === undefined) {
      return;
    }
    await earlierJournal(world).transition(entry.id, 'delivered');

    await fireEvent.press(screen.getByRole('button', { name: 'Zrušiť' }));
    await pressAlertButton(alert, 'Zahodiť');

    await waitFor(() => {
      expect(world.logs).toContain(
        `The discarded send ${entry.id} changed meanwhile, so it was kept`,
      );
    });
    expect(await journalEntries(app.services)).toEqual([
      expect.objectContaining({ id: entry.id, state: 'delivered' }),
    ]);
  });

  it('does not recreate an entry that left the journal while its composer was open', async () => {
    const world = await startSendWorld(cleanups);
    const app = await writeAndSend(world);
    const entry = await reopenedEntry(app);
    if (entry === undefined) {
      return;
    }
    await earlierJournal(world).remove(entry.id);

    await pressSend();

    expect(await screen.findByText(STALE)).toBeTruthy();
    expect(screen.queryByText(PREPARE_FAILED)).toBeNull();
    expect(await journalEntries(app.services)).toEqual([]);
    await flushSends(app.services);
    expect(await receivedMails(world.recipient)).toEqual([]);
  });

  it('tells a composer whose entry was found sent meanwhile that it cannot send it', async () => {
    const alert = spyOnAlert();
    const world = await startSendWorld(cleanups);
    const app = await writeAndSend(world);
    const entry = await reopenedEntry(app);
    if (entry === undefined) {
      return;
    }
    await earlierJournal(world).transition(entry.id, 'delivered');

    await pressSend();

    expect(await screen.findByText(STALE)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Zrušiť' }));
    await pressAlertButton(alert, 'Zahodiť');

    await waitFor(() => {
      expect(screen.queryByRole('header', { name: 'Nový mail' })).toBeNull();
    });
    expect(await journalEntries(app.services)).toEqual([
      expect.objectContaining({ id: entry.id, state: 'delivered' }),
    ]);
  });
});
