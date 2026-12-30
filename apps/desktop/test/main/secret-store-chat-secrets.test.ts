import { NamespacedSecretStore } from '@relay/local-runtime';
import { DEFAULT_CALLER } from '@relay/local-runtime/ipc';
import { type ChatCredentials, slackConnectionId } from '@relay/shared/domain';
import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPlatformInfrastructure } from '../../src/main/composition/main-infrastructure';
import { resolveLocalPaths } from '../../src/main/composition/local-paths';
import { createSecureHandlers } from '../../src/main/handlers/secure-handlers';
import { EncryptedFileSecretStore } from '../../src/main/secure/encrypted-file-secret-store';
import { AesTestCipher } from './support/aes-test-cipher';
import { ManualTime } from './support/manual-time';
import { createTestLogger } from './support/memory-log-sink';
import { createTempDir, type TempDir } from './support/temp-dir';

const credentials: ChatCredentials = {
  provider: 'slack',
  userToken: 'xoxp-test-user',
  appToken: 'xapp-test-app',
};
const first = slackConnectionId('T1', 'U1');
const second = slackConnectionId('T2', 'U1');

describe('SecretStoreChatSecrets', () => {
  let dir: TempDir;
  const cipher = new AesTestCipher();

  const platformAt = () =>
    createPlatformInfrastructure({
      paths: resolveLocalPaths(dir.path, dir.path),
      cipher,
      clock: new ManualTime(),
      logger: createTestLogger().logger,
    });

  beforeEach(async () => {
    dir = await createTempDir();
  });

  afterEach(async () => {
    await dir.remove();
  });

  it('keeps one encrypted entry per connection and reads it back after a restart', async () => {
    const other = { ...credentials, userToken: 'xoxp-test-other' };
    const { chatSecrets, paths } = platformAt();
    await chatSecrets.set(first, credentials);
    await chatSecrets.set(second, other);

    const stored = await readFile(paths.secrets, 'utf8');
    expect(stored).not.toContain('xoxp-');
    expect(stored).not.toContain('xapp-');

    const restarted = platformAt().chatSecrets;
    await expect(restarted.get(first)).resolves.toEqual(credentials);
    await restarted.delete(first);
    await expect(restarted.get(first)).resolves.toBeNull();
    await expect(restarted.get(second)).resolves.toEqual(other);
  });

  it('never exposes the tokens to the secure storage channels of the renderer', async () => {
    const { chatSecrets, rendererSecrets } = platformAt();
    await chatSecrets.set(first, credentials);
    const read = createSecureHandlers(rendererSecrets)['secure.get'];

    for (const key of [first, `chat/${first}`, `../chat/${first}`]) {
      await expect(read?.({ key }, DEFAULT_CALLER)).resolves.toEqual({ value: null });
    }
  });

  it('ignores an entry that is not a valid credential', async () => {
    const { chatSecrets, paths } = platformAt();
    const raw = new NamespacedSecretStore(
      new EncryptedFileSecretStore(paths.secrets, cipher),
      'chat',
    );
    await raw.set(first, JSON.stringify({ ...credentials, userToken: 'xoxc-browser' }));

    await expect(chatSecrets.get(first)).resolves.toBeNull();
  });
});
