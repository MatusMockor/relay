import { chmod, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { writePrivateFile } from '../../src/secrets/private-file';
import { FileSettingsRepository } from '../../src/setup/file-settings-repository';
import { planSettings } from '../../src/setup/plan-settings';
import { resolveSetupPaths } from '../../src/setup/setup-paths';
import { readStoredFiles } from '../../src/setup/stored-files';
import { APPLICATION_ID, OWNER_ID } from '../discord/support/interactions';
import { OTHER_TOKEN, SetupHarness, TOKEN } from './support/setup-harness';

const OLD_APPLICATION_ID = '100000000000000009';

const oldSettings = (tokenFile: string): string[] => [
  `DISCORD_APPLICATION_ID=${OLD_APPLICATION_ID}`,
  `DISCORD_OWNER_ID=${OWNER_ID}`,
  `DISCORD_BOT_TOKEN_FILE=${tokenFile}`,
];

const replaceToken = async (harness: SetupHarness, token: string): Promise<void> => {
  const path = await harness.privateFile('token', token);
  const { exitCode, text } = await harness.pipe(['--token-file', path, '--yes']);
  expect(exitCode, text).toBe(0);
};

describe('a new token of agent-bridge setup', () => {
  it('is not used with the old application when the save is cut short', async () => {
    const harness = await SetupHarness.start();
    await harness.configure(oldSettings(harness.tokenFile), OTHER_TOKEN);
    const paths = resolveSetupPaths({ HOME: harness.home });
    const draft = { applicationId: APPLICATION_ID, ownerId: OWNER_ID, botToken: TOKEN };
    const plan = planSettings(
      await readStoredFiles(paths),
      draft,
      paths,
      join(harness.configDir, 'discord-token-new'),
    );

    expect(plan.contents.map(({ path }) => path).at(-1)).toBe(harness.envFile);
    for (const { path, content } of plan.contents.slice(0, -1)) {
      await writePrivateFile(path, content);
    }

    expect(await new FileSettingsRepository(paths).load()).toEqual({
      applicationId: OLD_APPLICATION_ID,
      ownerId: OWNER_ID,
      botToken: OTHER_TOKEN,
    });
  });

  it('replaces only a token file that setup created', async () => {
    const harness = await SetupHarness.start();
    await harness.configure(oldSettings(harness.tokenFile), OTHER_TOKEN);
    await replaceToken(harness, TOKEN);
    const first = await harness.savedToken();
    expect(first.content).toBe(`${TOKEN}\n`);
    expect(await harness.configuration()).toMatchObject({ 'discord-token': `${OTHER_TOKEN}\n` });

    await replaceToken(harness, OTHER_TOKEN);
    const second = await harness.savedToken();
    expect(second.content).toBe(`${OTHER_TOKEN}\n`);
    expect(Object.keys(await harness.configuration()).sort()).toEqual(
      ['discord-token', second.name, 'env'].sort(),
    );
  });

  it('leaves a token file outside of its folder alone', async () => {
    const harness = await SetupHarness.start();
    const outside = join(harness.home, 'discord-token-11111111-1111-4111-8111-111111111111');
    await writeFile(outside, OTHER_TOKEN, { mode: 0o600 });
    await harness.configure(oldSettings(outside));
    await replaceToken(harness, TOKEN);

    expect(await harness.modes(outside)).toEqual([0o600]);
    expect((await harness.savedToken()).content).toBe(`${TOKEN}\n`);
  });

  it.skipIf(process.getuid?.() === 0)('changes nothing when it cannot be written', async () => {
    const harness = await SetupHarness.start();
    await harness.configure(oldSettings(harness.tokenFile), OTHER_TOKEN);
    const before = await harness.configuration();
    const path = await harness.privateFile('token', TOKEN);
    await chmod(harness.configDir, 0o500);
    const { exitCode, text } = await harness.pipe(['--token-file', path, '--yes']);
    await chmod(harness.configDir, 0o700);

    expect(exitCode).toBe(1);
    expect(text).toContain('EACCES');
    expect(await harness.configuration()).toEqual(before);
  });
});
