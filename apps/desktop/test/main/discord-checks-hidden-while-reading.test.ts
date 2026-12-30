import {
  openBridgeDatabase,
  SqliteLaunchDetailsRepository,
  SqliteLaunchRecordRepository,
} from '@relay/discord-bridge';
import { DeviceSettingsStore, EventHub, systemClock } from '@relay/local-runtime';
import { DeviceSettingsSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDiscordCheckHandlers } from '../../src/main/discord-launch/checks/discord-check-handlers';
import { DiscordChecks } from '../../src/main/discord-launch/checks/discord-checks';
import { discordHidden } from '../../src/main/discord-launch/discord-visibility';
import { DataFolders } from '../../src/main/discord-launch/setup/data-folders';
import { DiscordSettingsStore } from '../../src/main/discord-launch/setup/discord-settings-store';
import { EncryptedFileSecretStore } from '../../src/main/secure/encrypted-file-secret-store';
import { JsonFile } from '../../src/main/storage/json-file';
import { VisibilityGuard } from '../../src/main/visibility/visibility-guard';
import { AesTestCipher } from './support/aes-test-cipher';
import { createTempDir, type TempDir } from './support/temp-dir';

const DATA_FOLDER = '6f1c2a34-0b7d-4c1e-9a52-3d1f0e8b7c65';
const TEXT = 'Tajný export padá';

class ObservedSecrets extends EncryptedFileSecretStore {
  onRead: () => Promise<unknown> = () => Promise.resolve();

  override async get(key: string): Promise<string | null> {
    const value = await super.get(key);
    await this.onRead();
    return value;
  }
}

let dir: TempDir;

beforeEach(async () => {
  dir = await createTempDir();
});

afterEach(() => dir.remove());

const recordCheck = async (dataDir: string): Promise<void> => {
  const database = await openBridgeDatabase(dataDir);
  await new SqliteLaunchRecordRepository(database.db).save({
    requestKey: 'check-1',
    sourceFingerprint: 'check-1',
    container: {
      kind: 'discord',
      workspaceId: '200000000000000001',
      containerId: '200000000000000002',
      name: 'general',
      url: null,
    },
    choice: {
      environmentId: 'env-1',
      projectId: 'alpha',
      folderPath: null,
      instanceId: 'agent-1',
      model: 'model-1',
      action: 'check',
    },
    remember: false,
    outcome: {
      status: 'started',
      environmentId: 'env-1',
      threadId: 'thread-1',
      url: 'https://t3.example.test/threads/env-1/thread-1',
    },
    isFollowUpPending: false,
    createdAt: systemClock.now().toISOString(),
  });
  await new SqliteLaunchDetailsRepository(database.db).save({
    requestKey: 'check-1',
    excerpt: TEXT,
    projectTitle: 'Projekt alpha',
    modelLabel: 'Agent - Model 1',
  });
  database.close();
};

describe('checks being read while Discord gets hidden', () => {
  it('are not handed over', async () => {
    const secrets = new ObservedSecrets(dir.file('secrets.bin'), new AesTestCipher());
    const settings = new DiscordSettingsStore(secrets);
    await settings.save({
      applicationId: '100000000000000001',
      applicationName: 'Môj most',
      ownerId: '100000000000000002',
      botToken: 'fake.bot-token_value',
      replyStyle: null,
      terminalDataDir: null,
      t3ServerUrl: null,
      dataFolder: DATA_FOLDER,
    });
    const folders = new DataFolders(dir.path, settings);
    await recordCheck(folders.pathOf(DATA_FOLDER));
    const deviceSettings = new DeviceSettingsStore(
      new JsonFile(dir.file('device-settings.json'), DeviceSettingsSchema),
    );
    const { 'local.discordChecks.list': list } = createDiscordCheckHandlers({
      checks: new DiscordChecks({ settings, folders, clock: systemClock }),
      checksVisibility: new VisibilityGuard(deviceSettings, discordHidden),
      launch: { changes: new EventHub() },
    });

    expect(await list?.(undefined, { ownerId: 'window-1' })).toMatchObject([{ excerpt: TEXT }]);
    secrets.onRead = () => deviceSettings.update({ hiddenSources: ['discord'] });

    await expect(list?.(undefined, { ownerId: 'window-1' })).rejects.toThrow(
      'Discord je v Relay skrytý.',
    );
  });
});
