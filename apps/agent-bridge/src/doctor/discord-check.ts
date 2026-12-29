import type { Clock } from '@relay/agent-launch';
import type { BridgeConfig } from '../config/bridge-config';
import {
  type DiscordLogin,
  type IdentifyWindow,
  checkDiscordLogin,
  identifyBlockedUntil,
  toIdentifyReport,
} from '../discord';
import { SqliteIdentifyWindowRepository, openBridgeDatabase } from '../persistence';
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

const readWindow = async ({
  dataDir,
  applicationId,
}: BridgeConfig): Promise<IdentifyWindow | null> => {
  const database = await openBridgeDatabase(dataDir);
  try {
    return await new SqliteIdentifyWindowRepository(database.db).find(applicationId);
  } finally {
    database.close();
  }
};

const minuteOf = (timeMs: number): string =>
  `${new Date(timeMs).toISOString().slice(0, 16).replace('T', ' ')} UTC`;

const describe = (
  login: DiscordLogin,
  window: IdentifyWindow | null,
  nowMs: number,
): CheckResult => {
  if (login.status !== 'ok') {
    return FAILURES[login.status];
  }
  const report = toIdentifyReport(login.information, nowMs);
  const untilMs = identifyBlockedUntil({ report, window }, nowMs);
  if (untilMs === null) {
    return passed('token platí');
  }
  return warned(
    `token platí, ale denný limit nových spojení je takmer vyčerpaný. Služba s novým spojením čaká do ${minuteOf(untilMs)}.`,
  );
};

export const discordCheck = ({ config, clock, apiUrl }: DiscordCheckOptions): DoctorCheck => ({
  name: 'Discord',
  run: async (): Promise<CheckResult> => {
    const login = await checkDiscordLogin(config.botToken, apiUrl);
    const window = await readWindow(config).catch(() => null);
    return describe(login, window, clock.now().getTime());
  },
});
