import type { AgentRun, HermesAgentConfig } from '@relay/shared/domain';
import type { AgentSource, AgentSourceReading } from '../core/agent-source';
import { AgentSourceError } from '../core/agent-source-error';
import { LastKnownRuns } from '../core/last-known-runs';
import { hermesUrl } from './hermes-url';
import { toHermesRuns } from './hermes-run-mapper';
import {
  HermesActiveListSchema,
  HermesProfilesSchema,
  HermesSessionListSchema,
} from './hermes-schemas';
import { HermesSocket } from './hermes-socket';
import type { HermesTickets } from './hermes-ticket-source';

const LIVE_LIMIT = 200;
const STORED_LIMIT = 50;

export interface HermesAgentSourceOptions {
  readonly config: HermesAgentConfig;
  readonly tickets: HermesTickets;
  readonly now?: () => Date;
}

interface HermesProfile {
  readonly name: string;
  readonly label: string;
}

interface HermesProfileReading {
  readonly label: string;
  readonly runs: AgentRun[];
  readonly isMissing: boolean;
}

export class HermesAgentSource implements AgentSource {
  readonly kind = 'hermes';
  private readonly lastKnown = new LastKnownRuns();

  constructor(private readonly options: HermesAgentSourceOptions) {}

  async read(signal: AbortSignal): Promise<AgentSourceReading> {
    const ticket = await this.options.tickets.take(signal);
    const socket = await HermesSocket.open(this.socketUrl(), ticket, signal);
    try {
      return await this.readProfiles(socket);
    } finally {
      socket.close();
    }
  }

  private async readProfiles(socket: HermesSocket): Promise<AgentSourceReading> {
    const { profiles } = await socket.call('profiles.list', {}, HermesProfilesSchema);
    this.lastKnown.keepOnly(new Set(profiles.map(({ name }) => name)));
    const now = this.options.now?.() ?? new Date();
    const readings = await Promise.all(
      profiles.map(({ name, display_name }) =>
        this.readProfile(socket, { name, label: display_name?.trim() || name }, now),
      ),
    );
    const missing = readings.filter(({ isMissing }) => isMissing).map(({ label }) => label);
    if (missing.length > 0 && missing.length === readings.length) {
      throw new AgentSourceError('offline', 'Hermes nevrátil žiadny profil.');
    }
    return {
      runs: readings.flatMap(({ runs }) => runs),
      detail: missing.length === 0 ? null : `Nenačítané profily: ${missing.join(', ')}.`,
    };
  }

  private async readProfile(
    socket: HermesSocket,
    profile: HermesProfile,
    now: Date,
  ): Promise<HermesProfileReading> {
    const { name, label } = profile;
    return this.sessionsOf(socket, profile, now).then(
      (runs) => {
        this.lastKnown.remember(name, runs, now);
        return { label, runs, isMissing: false };
      },
      (error: unknown) => {
        if (error instanceof AgentSourceError) {
          return { label, runs: this.lastKnown.recall(name, now), isMissing: true };
        }
        throw error;
      },
    );
  }

  private async sessionsOf(socket: HermesSocket, { name, label }: HermesProfile, now: Date) {
    const list = (scope: 'live' | 'stored', limit: number) =>
      socket.call(
        'session.list',
        { profile: name, scope, picker: true, limit },
        HermesSessionListSchema,
      );
    const [active, live, stored] = await Promise.all([
      socket.call('session.active_list', { profile: name }, HermesActiveListSchema),
      list('live', LIVE_LIMIT),
      list('stored', STORED_LIMIT),
    ]);
    return toHermesRuns(active.sessions, [...stored.sessions, ...live.sessions], {
      profile: name,
      profileName: label,
      baseUrl: this.options.config.baseUrl,
      now,
    });
  }

  private socketUrl(): URL {
    const url = hermesUrl(this.options.config.baseUrl, '/api/ws');
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return url;
  }
}
