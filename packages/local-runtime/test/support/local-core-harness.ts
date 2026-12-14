import type { RealtimeEvent } from '@relay/shared/realtime';
import type { DeviceSettings } from '@relay/shared/domain';
import { createSqliteLocalStore, LOCAL_USER_ID, migrate, openDatabase } from '@relay/store-sqlite';
import { disabledExtensions } from '../../src/composition/disabled-extensions';
import { createLocalCore, type LocalCore } from '../../src/composition/local-core';
import type { LocalCoreInput } from '../../src/composition/local-core-input';
import { systemClock } from '../../src/infra/system-clock';
import {
  refusingGoogleAuthorizer,
  unconfiguredGoogleClient,
} from '../../src/oauth/unavailable-google';
import { DeviceSettingsStore } from '../../src/settings/device-settings-store';
import type { LocalStore } from '../../src/store/local-store';
import { CountingScheduler } from './counting-scheduler';
import { ManualTime } from './manual-time';
import { memoryAttachments } from './memory-attachments';
import { MemoryJsonDocument } from './memory-json-document';
import { createTestLogger } from './memory-log-sink';
import { MemorySecretStore } from './memory-secret-store';
import { RandomIds } from './random-ids';
import { RecordingIntervalTimer } from './recording-interval-timer';
import { RecordingTcpOpener } from './recording-tcp-opener';
import { TestPowerEvents } from './test-power-events';

export interface RecordingPorts {
  readonly scheduler: CountingScheduler;
  readonly tcp: RecordingTcpOpener;
  readonly intervalTimer: RecordingIntervalTimer;
}

export interface LocalCoreHarness {
  readonly core: LocalCore;
  readonly store: LocalStore;
  readonly ports: RecordingPorts;
  readonly secrets: MemorySecretStore;
  readonly time: ManualTime;
  readonly power: TestPowerEvents;
  readonly events: RealtimeEvent[];
  close(): Promise<void>;
}

export type LocalCoreOverrides = Partial<
  Pick<
    LocalCoreInput,
    | 'unsubscribeSender'
    | 'attachmentExtractor'
    | 'clock'
    | 'googleClient'
    | 'googleAuthorizer'
    | 'tokenTransport'
    | 'verifyGoogleAccounts'
    | 'requireVerifiedGoogleIdentity'
    | 'googleReconnect'
    | 'imapCompression'
  >
>;

export const startLocalCore = (overrides: LocalCoreOverrides = {}): LocalCoreHarness => {
  const database = openDatabase(':memory:', { transactionScope: 'explicit' });
  migrate(database);
  const store = createSqliteLocalStore(database);
  const secrets = new MemorySecretStore();
  const ids = new RandomIds();
  const time = new ManualTime();
  const power = new TestPowerEvents();
  const ports: RecordingPorts = {
    scheduler: new CountingScheduler(),
    tcp: new RecordingTcpOpener(),
    intervalTimer: new RecordingIntervalTimer(),
  };
  const core = createLocalCore({
    userId: LOCAL_USER_ID,
    store,
    secrets,
    deviceSettings: new DeviceSettingsStore(new MemoryJsonDocument<DeviceSettings>()),
    attachments: memoryAttachments(ids, systemClock),
    ids,
    clock: systemClock,
    logger: createTestLogger().logger,
    timers: time,
    power,
    openTcp: ports.tcp.open,
    scheduler: ports.scheduler,
    intervalTimer: ports.intervalTimer,
    googleClient: unconfiguredGoogleClient,
    googleAuthorizer: refusingGoogleAuthorizer,
    allowPlaintextMail: true,
    verifyGoogleAccounts: false,
    extensions: disabledExtensions(),
    ...overrides,
  });
  const events: RealtimeEvent[] = [];
  core.hub.subscribe((event) => events.push(event));
  return {
    core,
    store,
    ports,
    secrets,
    time,
    power,
    events,
    close: async () => {
      await core.close();
      store.close();
    },
  };
};
