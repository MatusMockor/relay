import type { Clock } from '@relay/agent-launch';
import type { BridgeConfig } from '../config/bridge-config';
import {
  type DiscordLogin,
  type IdentifyWindow,
  checkDiscordLogin,
  identifyBlockedUntil,
  toIdentifyReport,
} from '../discord';
import { createIdentifyWindows, openBridgeDatabase } from '../persistence';
import { type CheckResult, type DoctorCheck, failed, passed, warned } from './doctor-check';

export interface DiscordCheckOptions {
  readonly config: BridgeConfig;
  readonly clock: Clock;
  readonly apiUrl?: string | undefined;
}

const FAILURES: Readonly<Record<Exclude<DiscordLogin['status'], 'ok'>, CheckResult>> = {
  'invalid-token': failed('token neplatí. Vytvor nový v Developer Portáli.'),
  unreachable: failed('neodpovedá. Skontroluj pripojenie na internet.'),
};

const UNVERIFIED_COUNT = 'počet nových spojení uložený v službe sa nepodarilo overiť.';

type StoredCount = { isRead: true; window: IdentifyWindow | null } | { isRead: false };

const readWindow = async ({
  dataDir,
  sharedDir,
  migrationsFolder,
  applicationId,
}: BridgeConfig): Promise<IdentifyWindow | null> => {
  const database = await openBridgeDatabase(dataDir, migrationsFolder);
  try {
    return await createIdentifyWindows(sharedDir, database.db).find(applicationId);
  } finally {
    database.close();
  }
};

const minuteOf = (timeMs: number): string =>
  `${new Date(timeMs).toISOString().slice(0, 16).replace('T', ' ')} UTC`;

const limitWarning = (untilMs: number): string =>
  `denný limit nových spojení je takmer vyčerpaný. Služba s novým spojením čaká do ${minuteOf(untilMs)}.`;

const readCount = async (config: BridgeConfig): Promise<StoredCount> => {
  try {
    return { isRead: true, window: await readWindow(config) };
  } catch {
    return { isRead: false };
  }
};

const describe = (login: DiscordLogin, count: StoredCount, nowMs: number): CheckResult => {
  if (login.status !== 'ok') {
    return FAILURES[login.status];
  }
  const report = toIdentifyReport(login.information, nowMs);
  const window = count.isRead ? count.window : null;
  const untilMs = identifyBlockedUntil({ report, window }, nowMs);
  const warnings = [
    ...(untilMs === null ? [] : [limitWarning(untilMs)]),
    ...(count.isRead ? [] : [UNVERIFIED_COUNT]),
  ];
  if (warnings.length === 0) {
    return passed('token platí');
  }
  return warned(`token platí, ale ${warnings.join(' Navyše ')}`);
};

export const discordCheck = ({ config, clock, apiUrl }: DiscordCheckOptions): DoctorCheck => ({
  name: 'Discord',
  run: async (): Promise<CheckResult> => {
    const login = await checkDiscordLogin(config.botToken, apiUrl);
    const count = await readCount(config);
    return describe(login, count, clock.now().getTime());
  },
});
