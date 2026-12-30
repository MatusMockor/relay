import { TerminalSetup } from '@relay/discord-bridge';
import { APPLICATION_ID, type FakeDiscord, OWNER_ID } from '@relay/discord-bridge/testing';
import {
  DeviceSettingsStore,
  NamespacedSecretStore,
  systemClock,
  systemTimers,
} from '@relay/local-runtime';
import { DeviceSettingsSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NodeServiceSpawner } from '../../src/main/discord-launch/process/service-process';
import { ServiceSupervisor } from '../../src/main/discord-launch/process/service-supervisor';
import { ServiceControl } from '../../src/main/discord-launch/service/service-control';
import { ServicePlanner } from '../../src/main/discord-launch/service/service-plan';
import { DataFolders } from '../../src/main/discord-launch/setup/data-folders';
import { DiscordSettingsStore } from '../../src/main/discord-launch/setup/discord-settings-store';
import {
  LaunchPreferencesSchema,
  LaunchPreferencesStore,
} from '../../src/main/discord-launch/setup/launch-preferences';
import { T3ConnectionStore } from '../../src/main/launcher/t3/t3-connection-store';
import { EncryptedFileSecretStore } from '../../src/main/secure/encrypted-file-secret-store';
import { JsonFile } from '../../src/main/storage/json-file';
import { AesTestCipher } from './support/aes-test-cipher';
import {
  DISCORD_MIGRATIONS,
  DISCORD_TOKEN,
  isAlive,
  nodeServiceCommand,
  startFakeDiscord,
} from './support/discord-service';
import { createTestLogger } from './support/memory-log-sink';
import { createTempDir, type TempDir } from './support/temp-dir';

const WITHIN = { timeout: 15_000, interval: 20 };
const SETTINGS = {
  applicationId: APPLICATION_ID,
  applicationName: 'Môj most',
  ownerId: OWNER_ID,
  botToken: DISCORD_TOKEN,
  replyStyle: null,
  terminalDataDir: null,
  t3ServerUrl: null,
  dataFolder: '3f0e4c52-6d0b-4a44-9a53-0c6f3a1f7a10',
};

let dir: TempDir;
let discord: FakeDiscord;
let settings: DiscordSettingsStore;
let preferences: LaunchPreferencesStore;
let supervisor: ServiceSupervisor;
let control: ServiceControl;
let frozen: number;
let phases: string[];

const reach = (phase: string) =>
  vi.waitFor(() => {
    expect(supervisor.status.phase).toBe(phase);
  }, WITHIN);

const switchTo = async (enabled: boolean): Promise<void> => {
  await preferences.update({ enabled });
  void control.apply();
};

const use = async (botToken: string): Promise<void> => {
  await settings.save({ ...SETTINGS, botToken });
  void control.apply();
};

const freeze = (): void => {
  expect(supervisor.pid).not.toBeNull();
  frozen = supervisor.pid ?? 0;
  process.kill(frozen, 'SIGSTOP');
};

const thaw = (): void => {
  process.kill(frozen, 'SIGCONT');
};

const settled = async (): Promise<void> => {
  await control.apply();
  expect(isAlive(frozen)).toBe(false);
};

beforeEach(async () => {
  dir = await createTempDir();
  discord = await startFakeDiscord();
  const { logger } = createTestLogger();
  const secrets = new NamespacedSecretStore(
    new EncryptedFileSecretStore(dir.file('secrets.bin'), new AesTestCipher()),
    'discord-launch',
  );
  const deviceSettings = new DeviceSettingsStore(
    new JsonFile(dir.file('device-settings.json'), DeviceSettingsSchema),
  );
  await deviceSettings.update({ features: { launcher: true } });
  settings = new DiscordSettingsStore(secrets);
  preferences = new LaunchPreferencesStore(
    new JsonFile(dir.file('discord-launch.json'), LaunchPreferencesSchema),
  );
  supervisor = new ServiceSupervisor({
    spawner: new NodeServiceSpawner({
      commandLine: nodeServiceCommand(),
      env: process.env,
      timers: systemTimers,
    }),
    timers: systemTimers,
    clock: systemClock,
    logger,
  });
  const planner = new ServicePlanner({
    deviceSettings,
    preferences,
    settings,
    connections: new T3ConnectionStore(secrets),
    terminal: new TerminalSetup({ HOME: dir.file('home') }),
    defaultServerUrl: 'http://127.0.0.1:1/mcp',
    folders: new DataFolders(dir.file('data'), settings),
    migrationsFolder: DISCORD_MIGRATIONS,
    discordApiUrl: discord.apiUrl,
  });
  control = new ServiceControl({ planner, supervisor, deviceSettings, logger });
  await settings.save(SETTINGS);
  await preferences.update({ enabled: true });
  await control.start();
  await reach('running');
  phases = [];
  supervisor.changes.subscribe(({ phase }) => phases.push(phase));
  freeze();
});

afterEach(async () => {
  await control.close();
  await discord.close();
  await dir.remove();
});

describe.skipIf(process.platform === 'win32')('changes while the old service still stops', () => {
  it('stays off when it was switched off during a token replacement', async () => {
    await use('fake.second-token_value');
    await reach('stopping');
    await switchTo(false);
    thaw();
    await settled();

    expect(supervisor.status.phase).toBe('off');
    expect(supervisor.pid).toBeNull();
    expect(phases).not.toContain('connecting');
    expect(discord.identifies).toBe(1);
  });

  it('starts once with the last token after several replacements', async () => {
    await use('fake.second-token_value');
    await reach('stopping');
    await use('fake.third-token_value');
    await use('fake.fourth-token_value');
    thaw();
    await settled();
    await reach('running');

    expect(discord.identifies).toBe(2);
    expect(discord.requests.at(-1)?.authorization).toBe('Bot fake.fourth-token_value');
  });

  it('runs again when it was switched off and on', async () => {
    await switchTo(false);
    await reach('stopping');
    await switchTo(true);
    thaw();
    await settled();
    await reach('running');

    expect(discord.identifies).toBe(2);
  });

  it('follows the last of several switches', async () => {
    await switchTo(false);
    await reach('stopping');
    await switchTo(true);
    await use('fake.second-token_value');
    await switchTo(false);
    thaw();
    await settled();

    expect(supervisor.pid).toBeNull();
    expect(phases).not.toContain('connecting');
    expect(discord.identifies).toBe(1);
  });

  it('starts nothing when Relay quits during a token replacement', async () => {
    await use('fake.second-token_value');
    await reach('stopping');
    const closed = control.close();
    thaw();
    await closed;

    expect(isAlive(frozen)).toBe(false);
    expect(supervisor.pid).toBeNull();
    expect(phases).not.toContain('connecting');
    expect(discord.identifies).toBe(1);
  });
});
