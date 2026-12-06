import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  launchApp,
  maybeSentRow,
  newMessageId,
  SUBJECT,
  seedEntry,
} from '../../../../test/support/recovery-driver';
import { journalEntries } from '../../../../test/support/send-driver';
import { type Cleanups, type SendWorld, startSendWorld } from '../../../../test/support/send-world';
import { appendToSent } from '../../../../test/support/sent-folder';
import { resetComposerSessions } from '../composer-sessions';

jest.setTimeout(90_000);

const UNKNOWN = 'Stav mailu sa nedá overiť';
const SHORT_LOOKUP_MS = 1_500;
const PAST_TIMEOUT = { timeout: 10_000 };

describe('checking interrupted sends in Odoslané against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const worldWithSentFolder = async (): Promise<SendWorld> => {
    const world = await startSendWorld(cleanups);
    await appendToSent(world, newMessageId(world), 'Iny mail');
    return world;
  };

  it('lists a send missing in Odoslané when its uncertain mark cannot be written', async () => {
    const world = await worldWithSentFolder();
    const entry = await seedEntry(world, { state: 'sending' });
    world.folder.makeReadOnly();

    const app = await launchApp(world);

    expect(await maybeSentRow()).toBeTruthy();
    expect(await journalEntries(app.services)).toEqual([
      expect.objectContaining({ id: entry.id, state: 'sending' }),
    ]);
    expect(world.logs).toContainEqual(
      expect.stringContaining(`The send ${entry.id} could not be marked uncertain`),
    );
  });

  it('keeps a send found in Odoslané visible until its delivered mark is written', async () => {
    const world = await worldWithSentFolder();
    const entry = await seedEntry(world, { state: 'sending' });
    await appendToSent(world, entry.messageIdHeader);
    world.folder.refuseWrite = (text) => text.includes('"state":"delivered"');

    const app = await launchApp(world);
    const retry = await screen.findByRole('button', {
      name: `${UNKNOWN}, ${SUBJECT}, Skúsiť znova`,
    });
    expect(await journalEntries(app.services)).toEqual([
      expect.objectContaining({ id: entry.id, state: 'sending' }),
    ]);
    world.folder.refuseWrite = null;
    await fireEvent.press(retry);

    expect(await screen.findByText(`Mail bol odoslaný: ${SUBJECT}`)).toBeTruthy();
    await waitFor(async () => {
      expect(await journalEntries(app.services)).toEqual([]);
    });
  });

  it('answers a lookup that never settles as unknown and lets it be checked again', async () => {
    const world = await worldWithSentFolder();
    await seedEntry(world, { state: 'sending' });
    const held = world.tap.holdRequest('local.send.lookup');

    await launchApp(world, undefined, SHORT_LOOKUP_MS);
    const retry = await screen.findByRole(
      'button',
      { name: `${UNKNOWN}, ${SUBJECT}, Skúsiť znova` },
      PAST_TIMEOUT,
    );
    expect(world.tap.calls('local.send.lookup')).toHaveLength(1);

    await fireEvent.press(retry);

    expect(await maybeSentRow()).toBeTruthy();
    expect(world.tap.calls('local.send.lookup')).toHaveLength(2);
    held.release();
    await waitFor(() => {
      expect(screen.queryByText(UNKNOWN)).toBeNull();
    });
  });
});
