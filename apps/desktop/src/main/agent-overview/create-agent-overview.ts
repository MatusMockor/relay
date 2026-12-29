import {
  AgentSourceCollector,
  createAgentSources,
  NodeHttpTransport,
  T3SignIn,
} from '@relay/agent-overview';
import type { Clock, Logger } from '@relay/engine';
import {
  type DeviceSettingsStore,
  type SecretStore,
  SingleFlightOAuth,
  type Timers,
  type UrlOpener,
} from '@relay/local-runtime';
import { AgentOverviewConfigSchema } from '@relay/shared/domain';
import { JsonFile } from '../storage/json-file';
import { AgentConfigStore } from './agent-config-store';
import type { AgentOverviewHandlerDeps } from './agent-overview-handlers';
import { AgentOverviewService } from './agent-overview-service';
import { AgentSetupService } from './agent-setup-service';
import { HermesSignIn } from './hermes-sign-in';
import { createAgentCredentialStores } from './secret-store-agent-credentials';

export interface AgentOverviewInput {
  readonly configFile: string;
  readonly secrets: SecretStore;
  readonly deviceSettings: DeviceSettingsStore;
  readonly opener: UrlOpener;
  readonly timers: Timers;
  readonly clock: Clock;
  readonly logger: Logger;
}

export interface AgentOverviewModule {
  readonly handlers: AgentOverviewHandlerDeps;
  start(): Promise<void>;
  close(): Promise<void>;
}

export const createAgentOverview = (input: AgentOverviewInput): AgentOverviewModule => {
  const now = () => input.clock.now();
  const logger = input.logger.child({ component: 'agent-overview' });
  const transport = new NodeHttpTransport();
  const credentials = createAgentCredentialStores(input.secrets);
  const config = new AgentConfigStore(new JsonFile(input.configFile, AgentOverviewConfigSchema));
  const flights = new SingleFlightOAuth();
  const overview = new AgentOverviewService({
    deviceSettings: input.deviceSettings,
    loadSources: async () =>
      createAgentSources({
        config: await config.get(),
        transport,
        t3Credentials: credentials.t3,
        hermesCredentials: credentials.hermes,
        now,
      }),
    collector: new AgentSourceCollector({
      now,
      onUnexpected: (source, error) => {
        logger.warn('Agent source failed unexpectedly', { source, error });
      },
    }),
    timers: input.timers,
    logger,
  });
  const setup = new AgentSetupService({
    config,
    credentials,
    overview,
    t3SignIn: new T3SignIn(transport, now),
    hermesSignIn: new HermesSignIn(transport, input.opener),
    flights,
  });
  return {
    handlers: { overview, setup },
    start: () => overview.start(),
    close: async () => {
      await flights.shutdown();
      await overview.stop();
    },
  };
};
