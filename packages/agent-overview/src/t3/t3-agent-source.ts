import type { AgentRun, T3AgentConfig } from '@relay/shared/domain';
import type { AgentSource, AgentSourceReading } from '../core/agent-source';
import { AgentSourceError } from '../core/agent-source-error';
import { LastKnownRuns } from '../core/last-known-runs';
import { joinDetails } from '../core/text';
import type { HttpTransport } from '../http/http-transport';
import type { T3Credentials, T3CredentialStore } from './t3-credentials';
import { type T3Environment, T3EnvironmentReader } from './t3-environment-reader';
import { T3FinishTimes } from './t3-finish-times';
import { T3McpClient } from './t3-mcp-client';
import { T3EnvironmentLinksSchema } from './t3-schemas';
import { createT3ReadTransport } from './t3-transport';

const EXPIRY_WARNING_MS = 3 * 24 * 60 * 60_000;

export interface T3AgentSourceOptions {
  readonly config: T3AgentConfig;
  readonly credentials: T3CredentialStore;
  readonly transport: HttpTransport;
  readonly now?: () => Date;
}

interface LinkedRead {
  readonly status: string;
  readonly now: Date;
  readonly signal: AbortSignal;
}

interface LinkedReading {
  readonly runs: AgentRun[];
  readonly isComplete: boolean;
  readonly unavailable: string | null;
}

const expiryWarning = (expiresAt: string, now: Date): string | null => {
  if (Date.parse(expiresAt) - now.getTime() > EXPIRY_WARNING_MS) {
    return null;
  }
  const expiry = new Date(expiresAt);
  const date = expiry.toLocaleDateString('sk-SK');
  const time = expiry.toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' });
  const moment = date === now.toLocaleDateString('sk-SK') ? `dnes o ${time}` : date;
  return `Prihlásenie do T3 Code vyprší ${moment}.`;
};

export class T3AgentSource implements AgentSource {
  readonly kind = 't3';
  private readonly transport: HttpTransport;
  private readonly finishTimes = new T3FinishTimes();
  private readonly lastKnown = new LastKnownRuns();
  private client: { readonly accessToken: string; readonly mcp: T3McpClient } | null = null;

  constructor(private readonly options: T3AgentSourceOptions) {
    this.transport = createT3ReadTransport(options.transport, options.config.mcpUrl);
  }

  async read(signal: AbortSignal): Promise<AgentSourceReading> {
    const now = this.options.now?.() ?? new Date();
    const credentials = await this.signedIn(now);
    const client = this.clientFor(credentials.accessToken);
    const reader = new T3EnvironmentReader(
      client,
      { webUrl: this.options.config.webUrl, now },
      this.finishTimes,
    );
    const own = await client.call('t3_environment_links', {}, T3EnvironmentLinksSchema, signal);
    const machines = new Set([own, ...own.links].map(({ environmentId }) => environmentId));
    this.lastKnown.keepOnly(machines);
    this.finishTimes.keepOnly(machines);
    const [local, ...linked] = await Promise.all([
      reader.read(
        {
          environmentId: own.environmentId,
          machine: this.options.config.machineName,
          isLinked: false,
        },
        signal,
      ),
      ...own.links.map((link) =>
        this.readLinked(
          reader,
          { environmentId: link.environmentId, machine: link.label, isLinked: true },
          { status: link.status, now, signal },
        ),
      ),
    ]);
    const isComplete = [local, ...linked].every((reading) => reading.isComplete);
    const unavailable = linked
      .map((reading) => reading.unavailable)
      .filter((name) => name !== null);
    return {
      runs: [local, ...linked].flatMap((reading) => reading.runs),
      detail: joinDetails([
        unavailable.length === 0 ? null : `Nedostupné stroje: ${unavailable.join(', ')}.`,
        expiryWarning(credentials.expiresAt, now),
      ]),
      limited: !isComplete,
    };
  }

  private async readLinked(
    reader: T3EnvironmentReader,
    environment: T3Environment & { readonly machine: string },
    { status, now, signal }: LinkedRead,
  ): Promise<LinkedReading> {
    const { environmentId, machine } = environment;
    const missing = {
      runs: this.lastKnown.recall(environmentId, now),
      isComplete: true,
      unavailable: machine,
    };
    if (status !== 'reachable') {
      return missing;
    }
    return reader.read(environment, signal).then(
      (reading) => {
        this.lastKnown.remember(environmentId, reading.runs, now);
        return { ...reading, unavailable: null };
      },
      (error: unknown) => {
        if (error instanceof AgentSourceError) {
          return missing;
        }
        throw error;
      },
    );
  }

  private async signedIn(now: Date): Promise<T3Credentials> {
    const credentials = await this.options.credentials.get();
    if (credentials === null || credentials.mcpUrl !== this.options.config.mcpUrl) {
      throw new AgentSourceError('signInRequired', 'Prihlás sa do T3 Code v nastaveniach.');
    }
    if (Date.parse(credentials.expiresAt) <= now.getTime()) {
      throw new AgentSourceError(
        'signInRequired',
        'Prihlásenie do T3 Code vypršalo. Prihlás sa znova v nastaveniach.',
      );
    }
    return credentials;
  }

  private clientFor(accessToken: string): T3McpClient {
    if (this.client?.accessToken !== accessToken) {
      const mcp = new T3McpClient({
        transport: this.transport,
        mcpUrl: this.options.config.mcpUrl,
        accessToken,
      });
      this.client = { accessToken, mcp };
    }
    return this.client.mcp;
  }
}
