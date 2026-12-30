import {
  AgentSourceError,
  type HermesSession,
  type T3Credentials,
  type T3SignIn,
} from '@relay/agent-overview';
import { type Clock, ProviderError, ValidationError } from '@relay/engine';
import { OAuthFlowError } from '@relay/local-runtime';
import type {
  AgentConfigChange,
  AgentOverviewConfig,
  AgentOverviewSetup,
  AgentSignInInput,
  AgentSourceKind,
  SignInAgentSource,
} from '@relay/shared/domain';
import { type ValueSlot, writeWhile } from '../secure/write-while';
import type { AgentConfigStore } from './agent-config-store';
import type { AgentOverviewGate } from './agent-overview-gate';
import type { AgentOverviewService } from './agent-overview-service';
import type { AgentSignInFlights } from './agent-sign-in-flights';
import { signInStates } from './agent-sign-in-status';
import type { HermesSignIn } from './hermes-sign-in';
import type { AgentCredentialStores } from './secret-store-agent-credentials';

export interface AgentSetupServiceDeps {
  readonly config: AgentConfigStore;
  readonly credentials: AgentCredentialStores;
  readonly overview: Pick<AgentOverviewService, 'reload' | 'latest'>;
  readonly gate: Pick<AgentOverviewGate, 'assertVisible' | 'visiblePeriod'>;
  readonly t3SignIn: T3SignIn;
  readonly hermesSignIn: HermesSignIn;
  readonly hermesSession: Pick<HermesSession, 'abandon'>;
  readonly flights: AgentSignInFlights;
  readonly clock: Clock;
}

const readable = (error: unknown): unknown =>
  error instanceof AgentSourceError ? new ProviderError(error.message, { cause: error }) : error;

const cancelled = () => new OAuthFlowError('Prihlásenie bolo zrušené.');

const configured = <Config>(config: Config | null): Config => {
  if (config === null) {
    throw new ValidationError('Najprv ulož nastavenie zdroja.');
  }
  return config;
};

export class AgentSetupService {
  private changes: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: AgentSetupServiceDeps) {}

  async read(): Promise<AgentOverviewSetup> {
    const { credentials, overview, clock } = this.deps;
    const [config, t3, hermes] = await Promise.all([
      this.deps.config.get(),
      credentials.t3.get(),
      credentials.hermes.get(),
    ]);
    const facts = { config, t3, hermes, overview: overview.latest(), now: clock.now() };
    return { config, signIn: signInStates(facts) };
  }

  async configure(change: AgentConfigChange): Promise<AgentOverviewSetup> {
    if (change.source !== 'paperclip') {
      this.deps.flights.cancel(change.source);
    }
    const orphan = await this.exclusive(() => this.apply(change));
    await this.revoke(orphan);
    return this.reloaded(change.source);
  }

  async signIn(input: AgentSignInInput): Promise<AgentOverviewSetup> {
    const period = this.deps.gate.visiblePeriod(input.source);
    await this.deps.flights.run(input.source, (flight) =>
      this.authorize(input, AbortSignal.any([flight, period])),
    );
    return this.reloaded(input.source);
  }

  async signOut(source: SignInAgentSource): Promise<AgentOverviewSetup> {
    this.deps.flights.cancel(source);
    const orphan = await this.exclusive(() => this.forget(source));
    await this.revoke(orphan);
    return this.reloaded(source);
  }

  private async authorize(input: AgentSignInInput, signal: AbortSignal): Promise<void> {
    await this.deps.gate.assertVisible(input.source);
    const config = await this.exclusive(() => this.deps.config.get());
    try {
      await this.obtain(input, config, signal);
    } catch (error) {
      throw signal.aborted ? cancelled() : readable(error);
    }
  }

  private async obtain(
    input: AgentSignInInput,
    config: AgentOverviewConfig,
    signal: AbortSignal,
  ): Promise<void> {
    const { credentials, t3SignIn, hermesSignIn } = this.deps;
    if (input.source === 'hermes') {
      const issued = await hermesSignIn.signIn(configured(config.hermes), signal);
      if (!(await this.keep(signal, credentials.hermes, issued))) {
        throw cancelled();
      }
      return;
    }
    const { mcpUrl } = configured(config.t3);
    const issued = await t3SignIn.signIn({ mcpUrl, pairingCode: input.pairingCode, signal });
    if (!(await this.keep(signal, credentials.t3, issued))) {
      await this.revoke(issued);
      throw cancelled();
    }
  }

  private async keep<Credentials>(
    signal: AbortSignal,
    slot: ValueSlot<Credentials>,
    issued: Credentials,
  ): Promise<boolean> {
    const { kept } = await this.exclusive(() => writeWhile(signal, slot, issued));
    return kept;
  }

  private async apply(change: AgentConfigChange): Promise<T3Credentials | null> {
    const { config, hermesSession } = this.deps;
    const before = await config.get();
    const after = await config.apply(change);
    if (before.hermes?.baseUrl !== after.hermes?.baseUrl) {
      hermesSession.abandon();
    }
    if (change.config !== null || change.source === 'paperclip') {
      return null;
    }
    return this.forget(change.source);
  }

  private async forget(source: SignInAgentSource): Promise<T3Credentials | null> {
    const { credentials, hermesSession } = this.deps;
    if (source === 'hermes') {
      hermesSession.abandon();
      await credentials.hermes.delete();
      return null;
    }
    const current = await credentials.t3.get();
    await credentials.t3.delete();
    return current;
  }

  private async revoke(credentials: T3Credentials | null): Promise<void> {
    if (credentials !== null) {
      await this.deps.t3SignIn.signOut(credentials);
    }
  }

  private async reloaded(source: AgentSourceKind): Promise<AgentOverviewSetup> {
    await this.deps.overview.reload(source);
    return this.read();
  }

  private exclusive<Result>(work: () => Promise<Result>): Promise<Result> {
    const next = this.changes.then(work);
    this.changes = next.catch(() => undefined);
    return next;
  }
}
