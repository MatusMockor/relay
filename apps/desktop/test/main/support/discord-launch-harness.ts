import type { FakeT3Server } from '@relay/agent-launch/testing';
import { DeviceSettingsStore, NamespacedSecretStore, systemTimers } from '@relay/local-runtime';
import { applicationResponse, type FakeDiscord } from '@relay/discord-bridge/testing';
import { DeviceSettingsSchema } from '@relay/shared/domain';
import type {
  IpcInvokeArgs,
  IpcInvokeChannel,
  IpcInvokeOutput,
  RelayBridge,
} from '@relay/shared/ipc';
import { expect, vi } from 'vitest';
import { composeIpc } from '../../../src/main/composition/compose-ipc';
import {
  createDiscordLaunch,
  type DiscordLaunchModule,
} from '../../../src/main/composition/discord-launch';
import { EncryptedFileSecretStore } from '../../../src/main/secure/encrypted-file-secret-store';
import { JsonFile } from '../../../src/main/storage/json-file';
import { createRelayBridge } from '../../../src/preload/create-bridge';
import { InMemoryIpc } from '../in-memory-ipc';
import { AesTestCipher } from './aes-test-cipher';
import { DISCORD_MIGRATIONS, DISCORD_TOKEN, nodeServiceCommand } from './discord-service';
import { createTestLogger, MemoryLogSink } from './memory-log-sink';
import type { TempDir } from './temp-dir';

export const PAIRING_CODE = 'PAIR-1234';

const clock = { now: () => new Date() };

export class DiscordLaunchHarness {
  readonly logs = new MemoryLogSink();
  application = applicationResponse();
  private launch: DiscordLaunchModule;
  private bridge: RelayBridge;

  constructor(
    private readonly dir: TempDir,
    readonly discord: FakeDiscord,
    readonly t3: FakeT3Server,
    private readonly cipher = new AesTestCipher(),
  ) {
    discord.override = ({ path }) =>
      path === '/applications/@me' ? { status: 200, body: this.application } : null;
    [this.launch, this.bridge] = this.connect();
    this.launch.start();
  }

  get rendererBridge(): RelayBridge {
    return this.bridge;
  }

  async reopen(): Promise<void> {
    await this.launch.close();
    [this.launch, this.bridge] = this.connect();
    this.launch.start();
  }

  close(): Promise<void> {
    return this.launch.close();
  }

  request<C extends IpcInvokeChannel>(channel: C, ...args: IpcInvokeArgs<C>) {
    return this.bridge.invoke(channel, ...args);
  }

  async call<C extends IpcInvokeChannel>(
    channel: C,
    ...args: IpcInvokeArgs<C>
  ): Promise<IpcInvokeOutput<C>> {
    const result = await this.bridge.invoke(channel, ...args);
    expect(result).toMatchObject({ ok: true });
    return (result as Extract<typeof result, { ok: true }>).data;
  }

  async allow(launcher = true): Promise<void> {
    await this.call('settings.device.set', { hiddenSources: launcher ? [] : ['t3'] });
  }

  async verify(token = DISCORD_TOKEN): Promise<string> {
    const found = await this.call('local.discordLaunch.verify', { source: 'token', token });
    expect(found.status).toBe('found');
    return found.status === 'found' ? found.verificationId : '';
  }

  async setUp(): Promise<void> {
    await this.allow();
    const verificationId = await this.verify();
    await this.call('local.discordLaunch.save', {
      verificationId,
      ownerId: null,
      confirmed: false,
    });
  }

  async replace(token?: string): Promise<void> {
    const save = { verificationId: await this.verify(token), ownerId: null };
    const asked = await this.call('local.discordLaunch.save', { ...save, confirmed: false });
    expect(asked.status).toBe('confirmation-required');
    const saved = await this.call('local.discordLaunch.save', { ...save, confirmed: true });
    expect(saved.status).toBe('saved');
  }

  signIn() {
    this.t3.addPairingCode(PAIRING_CODE);
    return this.call('local.discordLaunch.signIn', {
      serverUrl: this.t3.mcpUrl,
      pairingCode: PAIRING_CODE,
    });
  }

  async reach(state: string): Promise<void> {
    await vi.waitFor(
      async () => {
        expect((await this.call('local.discordLaunch.state')).service.state).toBe(state);
      },
      { timeout: 15_000, interval: 30 },
    );
  }

  private connect(): [DiscordLaunchModule, RelayBridge] {
    const secrets = new EncryptedFileSecretStore(this.dir.file('secrets.bin'), this.cipher);
    const deviceSettings = new DeviceSettingsStore(
      new JsonFile(this.dir.file('device-settings.json'), DeviceSettingsSchema),
    );
    const { logger } = createTestLogger(this.logs);
    const launch = createDiscordLaunch({
      userData: this.dir.path,
      secrets: new NamespacedSecretStore(secrets, 'discord-launch'),
      deviceSettings,
      service: {
        commandLine: nodeServiceCommand(),
        migrationsFolder: DISCORD_MIGRATIONS,
        apiUrl: this.discord.apiUrl,
      },
      env: {
        ...process.env,
        HOME: this.dir.file('home'),
        XDG_DATA_HOME: '',
        AGENT_BRIDGE_ENV_FILE: '',
      },
      timers: systemTimers,
      clock,
      logger,
    });
    const routers = composeIpc({
      app: {
        name: 'Relay',
        version: '0.1.0',
        isPackaged: false,
        platform: 'linux',
        electronVersion: '45.3.2',
      },
      logger,
      deviceSettings,
      secrets: new NamespacedSecretStore(secrets, 'renderer'),
      discordLaunch: launch.handlers,
    });
    return [launch, createRelayBridge(new InMemoryIpc(routers), () => 'stream-1')];
  }
}
