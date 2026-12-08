import { screen, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { expectNeverHappens } from '../../../../test/support/never-happens';
import { launchApp, resumeApp, seedEntry } from '../../../../test/support/recovery-driver';
import { journalEntries } from '../../../../test/support/send-driver';
import { type Cleanups, startSendWorld } from '../../../../test/support/send-world';
import { appendToSent } from '../../../../test/support/sent-folder';
import { appToasts } from '../../../ui/toasts';
import { resetComposerSessions } from '../composer-sessions';

jest.setTimeout(90_000);

const RESOLVED = 'Mail bol odoslaný: Nova ponuka';
const LOOKUP = 'local.send.lookup';

describe('send recovery on a background launch', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('waits for the first active state before it recovers a send', async () => {
    const world = await startSendWorld(cleanups);
    const entry = await seedEntry(world, { state: 'sending' });
    await appendToSent(world, entry.messageIdHeader);
    Reflect.set(AppState, 'currentState', 'background');

    const app = await launchApp(world);

    await expectNeverHappens(() => world.tap.calls(LOOKUP).length > 0);
    expect(appToasts.toasts()).toEqual([]);
    expect((await journalEntries(app.services)).map(({ state }) => state)).toEqual(['sending']);

    Reflect.set(AppState, 'currentState', 'active');
    await resumeApp();

    expect(await screen.findByText(RESOLVED)).toBeTruthy();
    await waitFor(async () => {
      expect(await journalEntries(app.services)).toEqual([]);
    });
    expect(world.tap.calls(LOOKUP)).toHaveLength(1);
  });
});
