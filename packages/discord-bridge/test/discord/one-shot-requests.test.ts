import { expect, it, onTestFinished, vi } from 'vitest';
import { checkDiscordLogin } from '../../src/discord/gateway/check-login';
import { readCurrentApplication } from '../../src/discord/application/current-application';
import { registerDiscordCommands } from '../../src/discord/rest/register-commands';
import { APPLICATION_ID } from '../support';
import { FakeDiscord } from './support/fake-discord';

it('leaves no repeating timer that would keep the token after a single request', async () => {
  const discord = new FakeDiscord();
  await discord.listen();
  onTestFinished(() => discord.close());
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  onTestFinished(() => {
    vi.useRealTimers();
  });

  await checkDiscordLogin('fake', discord.apiUrl);
  await readCurrentApplication('fake', discord.apiUrl);
  await registerDiscordCommands({
    token: 'fake',
    applicationId: APPLICATION_ID,
    apiUrl: discord.apiUrl,
  }).catch(() => undefined);

  expect(vi.getTimerCount()).toBe(0);
});
