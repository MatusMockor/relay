import { AgentSourceError, type T3SignIn } from '@relay/agent-overview';
import { ProviderError, ValidationError } from '@relay/engine';
import type { SingleFlightOAuth } from '@relay/local-runtime';
import type {
  AgentConfigChange,
  AgentOverviewConfig,
  AgentOverviewSetup,
  AgentSignInInput,
  SignInAgentSource,
} from '@relay/shared/domain';
import type { AgentConfigStore } from './agent-config-store';
import type { AgentOverviewService } from './agent-overview-service';
import type { HermesSignIn } from './hermes-sign-in';
import type { AgentCredentialStores } from './secret-store-agent-credentials';

export interface AgentSetupServiceDeps {
  readonly config: AgentConfigStore;
  readonly credentials: AgentCredentialStores;
  readonly overview: Pick<AgentOverviewService, 'reload' | 'enabled'>;
  readonly t3SignIn: T3SignIn;
  readonly hermesSignIn: HermesSignIn;
  readonly flights: SingleFlightOAuth;
}

const readable = (error: unknown): never => {
  if (error instanceof AgentSourceError) {
    throw new ProviderError(error.message, { cause: error });
  }
  throw error;
};

export class AgentSetupService {
  constructor(private readonly deps: AgentSetupServiceDeps) {}

  async read(): Promise<AgentOverviewSetup> {
    const { config, credentials } = this.deps;
    const [current, t3, hermes] = await Promise.all([
      config.get(),
      credentials.t3.get(),
      credentials.hermes.get(),
    ]);
    const hasT3 = t3 !== null && t3.mcpUrl === current.t3?.mcpUrl;
    const hasHermes = hermes !== null && hermes.baseUrl === current.hermes?.baseUrl;
    return {
      config: current,
      signIn: {
        t3: { signedIn: hasT3, expiresAt: hasT3 ? t3.expiresAt : null },
        hermes: { signedIn: hasHermes, expiresAt: null },
      },
    };
  }

  async configure(change: AgentConfigChange): Promise<AgentOverviewSetup> {
    this.assertEnabled();
    await this.deps.config.apply(change);
    if (change.config === null && change.source !== 'paperclip') {
      await this.forget(change.source);
    }
    return this.reloaded();
  }

  async signIn(input: AgentSignInInput): Promise<AgentOverviewSetup> {
    this.assertEnabled();
    const config = await this.deps.config.get();
    await this.deps.flights.run((signal) => this.authorize(input, config, signal)).catch(readable);
    return this.reloaded();
  }

  async signOut(source: SignInAgentSource): Promise<AgentOverviewSetup> {
    this.assertEnabled();
    await this.forget(source);
    return this.reloaded();
  }

  private async authorize(
    input: AgentSignInInput,
    config: AgentOverviewConfig,
    signal: AbortSignal,
  ): Promise<void> {
    const { credentials, t3SignIn, hermesSignIn } = this.deps;
    if (input.source === 't3') {
      const { mcpUrl } = this.configured(config.t3);
      const { pairingCode } = input;
      await credentials.t3.set(await t3SignIn.signIn({ mcpUrl, pairingCode, signal }));
      return;
    }
    await credentials.hermes.set(await hermesSignIn.signIn(this.configured(config.hermes), signal));
  }

  private async forget(source: SignInAgentSource): Promise<void> {
    const { credentials, t3SignIn } = this.deps;
    if (source === 'hermes') {
      await credentials.hermes.delete();
      return;
    }
    const current = await credentials.t3.get();
    await credentials.t3.delete();
    if (current !== null) {
      await t3SignIn.signOut(current);
    }
  }

  private async reloaded(): Promise<AgentOverviewSetup> {
    await this.deps.overview.reload();
    return this.read();
  }

  private configured<Config>(config: Config | null): Config {
    if (config === null) {
      throw new ValidationError('Najprv ulož nastavenie zdroja.');
    }
    return config;
  }

  private assertEnabled(): void {
    if (!this.deps.overview.enabled()) {
      throw new ValidationError('Prehľad agentov je vypnutý.');
    }
  }
}
