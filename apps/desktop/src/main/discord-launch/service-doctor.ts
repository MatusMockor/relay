import {
  createDoctorChecks,
  type DoctorAdvice,
  runCheck,
  toBridgeConfig,
} from '@relay/discord-bridge';
import type { Clock } from '@relay/engine';
import type { DiscordLaunchCheck } from '@relay/shared/domain';
import type { T3ConnectionStore } from '../launcher/t3/t3-connection-store';
import type { ServicePlanner } from './service/service-plan';

const ADVICE: DoctorAdvice = {
  signIn: 'Prihlás sa v tejto časti znova.',
  signedAddress: 'uloženú adresu',
  checkedAddress: 'jeho adresu',
};

const NOT_SET_UP: DiscordLaunchCheck = {
  name: 'Nastavenie',
  status: 'failed',
  detail: 'Najprv over token bota a ulož aplikáciu.',
};

export class ServiceDoctor {
  constructor(
    private readonly planner: Pick<ServicePlanner, 'startCommand'>,
    private readonly connections: T3ConnectionStore,
    private readonly clock: Clock,
  ) {}

  async run(): Promise<DiscordLaunchCheck[]> {
    const command = await this.planner.startCommand();
    if (command === null) {
      return [NOT_SET_UP];
    }
    const { settings } = command;
    const checks = createDoctorChecks({
      config: toBridgeConfig(settings),
      clock: this.clock,
      t3Sessions: this.connections.sessionsOf(settings.t3McpUrl),
      advice: ADVICE,
      discordApiUrl: settings.discordApiUrl ?? undefined,
    });
    const results: DiscordLaunchCheck[] = [];
    for (const check of checks) {
      results.push({ name: check.name, ...(await runCheck(check)) });
    }
    return results;
  }
}
