import type { RealtimeEvent } from '@relay/shared/realtime';
import type { DeviceSettings } from '@relay/shared/domain';
import { createSqliteLocalStore, LOCAL_USER_ID, migrate, openDatabase } from '@relay/store-sqlite';
import { createLocalCore, type LocalCore } from '../../src/composition/local-core';
import { DeviceSettingsStore } from '../../src/settings/device-settings-store';
import { disabledCalendar, noAiRunners } from './disabled-extensions';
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
import { refusingGoogleAuthorizer, unconfiguredGoogleClient } from './unavailable-google';

export interface RecordingPorts {
  readonly scheduler: CountingScheduler;
  readonly tcp: RecordingTcpOpener;
  readonly intervalTimer: RecordingIntervalTimer;
}

export interface LocalCoreHarness {
  readonly core: LocalCore;
  readonly ports: RecordingPorts;
  readonly secrets: MemorySecretStore;
  readonly events: RealtimeEvent[];
  close(): Promise<void>;
}

const systemClock = { now: () => new Date() };

export const startLocalCore = (): LocalCoreHarness => {
  const database = openDatabase(':memory:', { transactionScope: 'explicit' });
  migrate(database);
  const store = createSqliteLocalStore(database);
  const secrets = new MemorySecretStore();
  const ids = new RandomIds();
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
    timers: new ManualTime(),
    power: new TestPowerEvents(),
    openTcp: ports.tcp.open,
    scheduler: ports.scheduler,
    intervalTimer: ports.intervalTimer,
    googleClient: unconfiguredGoogleClient,
    googleAuthorizer: refusingGoogleAuthorizer,
    allowPlaintextMail: true,
    verifyGoogleAccounts: false,
    extensions: {
      aiRunnerRegistry: noAiRunners,
      calendar: disabledCalendar,
      mailTools: null,
    },
  });
  const events: RealtimeEvent[] = [];
  core.hub.subscribe((event) => events.push(event));
  return {
    core,
    ports,
    secrets,
    events,
    close: async () => {
      await core.close();
      store.close();
    },
  };
};
