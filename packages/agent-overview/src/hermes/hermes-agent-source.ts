import type { AgentRun, HermesAgentConfig } from '@relay/shared/domain';
import type { AgentSource, AgentSourceReading } from '../core/agent-source';
import { AgentSourceError, isSignInRequired } from '../core/agent-source-error';
import { LastKnownRuns } from '../core/last-known-runs';
import { HermesConnection } from './hermes-connection';
import { HermesEndings } from './hermes-endings';
import { HermesNeeds } from './hermes-needs';
import {
  type HermesProfile,
  HermesProfileReader,
  type ProfileRead,
  type ProfileRuns,
} from './hermes-profile-reader';
import { HermesProfilesSchema } from './hermes-schemas';
import type { HermesSocket } from './hermes-socket';
import type { HermesTickets } from './hermes-ticket-source';
import type { StoredTurns } from './work/hermes-stored-messages';

export interface HermesAgentSourceOptions {
  readonly config: HermesAgentConfig;
  readonly tickets: HermesTickets;
  readonly turns: StoredTurns;
  readonly now?: () => Date;
  readonly idleMs?: number;
  readonly maxAgeMs?: number;
}

interface HermesProfileReading {
  readonly label: string;
  readonly runs: AgentRun[];
  readonly limited: boolean;
  readonly isMissing: boolean;
}

type ReadProfile = (profile: HermesProfile, input: ProfileRead) => Promise<ProfileRuns>;

export class HermesAgentSource implements AgentSource {
  readonly kind = 'hermes';
  private readonly lastKnown = new LastKnownRuns();
  private readonly connection: HermesConnection;
  private readonly reader: HermesProfileReader;
  private profiles: readonly HermesProfile[] | null = null;

  constructor(private readonly options: HermesAgentSourceOptions) {
    const { config, tickets, turns, idleMs, maxAgeMs } = options;
    this.connection = new HermesConnection({
      baseUrl: config.baseUrl,
      tickets,
      ...(idleMs === undefined ? {} : { idleMs }),
      ...(maxAgeMs === undefined ? {} : { maxAgeMs }),
    });
    this.reader = new HermesProfileReader({
      baseUrl: config.baseUrl,
      endings: new HermesEndings(turns),
      needs: new HermesNeeds(),
    });
  }

  read(signal: AbortSignal): Promise<AgentSourceReading> {
    return this.connection.use(signal, async (socket) => {
      const profiles = await this.listProfiles(socket);
      const names = new Set(profiles.map(({ name }) => name));
      this.lastKnown.keepOnly(names);
      this.reader.keepOnly(names);
      this.profiles = profiles;
      return this.collect(profiles, socket, signal, (profile, input) =>
        this.reader.read(profile, input),
      );
    });
  }

  readActive(signal: AbortSignal): Promise<AgentSourceReading> {
    const { profiles } = this;
    if (profiles === null) {
      return this.read(signal);
    }
    return this.connection.use(signal, (socket) =>
      this.collect(profiles, socket, signal, (profile, input) =>
        this.reader.readActive(profile, input),
      ),
    );
  }

  release(): void {
    this.connection.release();
  }

  private async listProfiles(socket: HermesSocket): Promise<HermesProfile[]> {
    const { profiles } = await socket.call('profiles.list', {}, HermesProfilesSchema);
    return profiles.map(({ name, display_name }) => ({
      name,
      label: display_name?.trim() || name,
    }));
  }

  private async collect(
    profiles: readonly HermesProfile[],
    socket: HermesSocket,
    signal: AbortSignal,
    read: ReadProfile,
  ): Promise<AgentSourceReading> {
    const input = { socket, signal, now: this.options.now?.() ?? new Date() };
    const readings = await Promise.all(
      profiles.map((profile) => this.readProfile(profile, input, read)),
    );
    const missing = readings.filter(({ isMissing }) => isMissing).map(({ label }) => label);
    if (missing.length > 0 && missing.length === readings.length) {
      throw new AgentSourceError('offline', 'Hermes nevrátil žiadny profil.');
    }
    return {
      runs: readings.flatMap(({ runs }) => runs),
      detail: missing.length === 0 ? null : `Nenačítané profily: ${missing.join(', ')}.`,
      limited: readings.some(({ limited }) => limited),
    };
  }

  private readProfile(
    profile: HermesProfile,
    input: ProfileRead,
    read: ReadProfile,
  ): Promise<HermesProfileReading> {
    const { name, label } = profile;
    return read(profile, input).then(
      ({ runs, limited }) => {
        this.lastKnown.remember(name, runs, input.now);
        return { label, runs, limited, isMissing: false };
      },
      (error: unknown) => {
        if (!(error instanceof AgentSourceError) || isSignInRequired(error)) {
          throw error;
        }
        const runs = this.lastKnown.recall(name, input.now);
        return { label, runs, limited: false, isMissing: true };
      },
    );
  }
}
