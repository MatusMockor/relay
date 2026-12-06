import { screen } from '@testing-library/react-native';
import { startNewMail, typeInto } from '../../../../test/support/composer-driver';
import { rotateGreenMailPassword } from '../../../../test/support/greenmail-password';
import { renderApp } from '../../../../test/support/render-app';
import { flushSends, pressSend, queuedEntry } from '../../../../test/support/send-driver';
import { type Cleanups, startSendWorld } from '../../../../test/support/send-world';
import { resetComposerSessions } from '../composer-sessions';

jest.setTimeout(90_000);

describe('send failure copy', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('explains an SMTP failure in Slovak without the raw provider message', async () => {
    const world = await startSendWorld(cleanups);
    await rotateGreenMailPassword(world.sender, 'changed-elsewhere');
    await renderApp(world.client, world.services);
    await startNewMail();
    await typeInto('Komu', world.recipient.email);
    await typeInto('Predmet', 'Nova ponuka');
    await typeInto('Text', 'Dobry den.');

    await pressSend();
    await queuedEntry(world.services);
    await flushSends(world.services);

    expect(
      await screen.findByText('Odoslanie zlyhalo: Komunikácia s poštovým serverom zlyhala.'),
    ).toBeTruthy();
    expect(screen.queryByText(/Sending failed/)).toBeNull();
  });
});
