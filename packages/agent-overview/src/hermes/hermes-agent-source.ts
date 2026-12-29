import type { AgentRun, HermesAgentConfig } from '@relay/shared/domain';
import type { AgentSource, AgentSourceReading } from '../core/agent-source';
import { AgentSourceError } from '../core/agent-source-error';
import type { HttpTransport } from '../http/http-transport';
import { HermesAuthClient, hermesUrl } from './hermes-auth-client';
import type { HermesCredentialStore } from './hermes-credentials';
import { toHermesRuns } from './hermes-run-mapper';
import {
  HermesActiveListSchema,
  HermesProfilesSchema,
  HermesSessionListSchema,
} from './hermes-schemas';
import { HermesSocket } from './hermes-socket';
import { HermesTicketSource } from './hermes-ticket-source';

const LIVE_LIMIT = 200;
const STORED_LIMIT = 50;

export interface HermesAgentSourceOptions {
  readonly config: HermesAgentConfig;
  readonly credentials: HermesCredentialStore;
  readonly transport: HttpTransport;
  readonly now?: () => Date;
}

interface HermesProfile {
  readonly name: string;
  readonly label: string;
}

export class HermesAgentSource implements AgentSource {
  readonly kind = 'hermes';
  private readonly tickets: HermesTicketSource;

  constructor(private readonly options: HermesAgentSourceOptions) {
    this.tickets = new HermesTicketSource(
      new HermesAuthClient(options.transport, options.config),
      options.credentials,
      options.config,
    );
  }

  async read(signal: AbortSignal): Promise<AgentSourceReading> {
    const ticket = await this.tickets.take(signal);
    const socket = await HermesSocket.open(this.socketUrl(), ticket, signal);
    try {
      return await this.readProfiles(socket);
    } finally {
      socket.close();
    }
  }

  private async readProfiles(socket: HermesSocket): Promise<AgentSourceReading> {
    const { profiles } = await socket.call('profiles.list', {}, HermesProfilesSchema);
    const readings = await Promise.all(
      profiles.map(({ name, display_name }) =>
        this.readProfile(socket, { name, label: display_name?.trim() || name }),
      ),
    );
    const missing = readings.filter(({ runs }) => runs === null).map(({ label }) => label);
    if (missing.length > 0 && missing.length === readings.length) {
      throw new AgentSourceError('offline', 'Hermes nevrátil žiadny profil.');
    }
    return {
      runs: readings.flatMap(({ runs }) => runs ?? []),
      detail: missing.length === 0 ? null : `Nenačítané profily: ${missing.join(', ')}.`,
    };
  }

  private async readProfile(
    socket: HermesSocket,
    profile: HermesProfile,
  ): Promise<{ label: string; runs: AgentRun[] | null }> {
    return this.sessionsOf(socket, profile).then(
      (runs) => ({ label: profile.label, runs }),
      (error: unknown) => {
        if (error instanceof AgentSourceError) {
          return { label: profile.label, runs: null };
        }
        throw error;
      },
    );
  }

  private async sessionsOf(socket: HermesSocket, { name, label }: HermesProfile) {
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
      now: this.options.now?.() ?? new Date(),
    });
  }

  private socketUrl(): URL {
    const url = hermesUrl(this.options.config.baseUrl, '/api/ws');
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return url;
  }
}
