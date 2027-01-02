import {
  AgentSourceCollector,
  createAgentSources,
  HermesSession,
  NodeHttpTransport,
  T3SignIn,
} from '@relay/agent-overview';
import type { Clock, Logger } from '@relay/engine';
import type { AgentOverviewEvent, AgentRun } from '@relay/shared/domain';
import {
  type DeviceSettingsStore,
  type EventHub,
  type SecretStore,
  type Timers,
  type UrlOpener,
} from '@relay/local-runtime';
import {
  AgentConfigStore,
  StoredAgentOverviewConfigSchema,
} from '../agent-overview/agent-config-store';
import { AgentOverviewGate } from '../agent-overview/agent-overview-gate';
import type { AgentOverviewHandlerDeps } from '../agent-overview/agent-overview-handlers';
import { AgentOverviewService } from '../agent-overview/agent-overview-service';
import { AgentSetupService } from '../agent-overview/agent-setup-service';
import { AgentSignInFlights } from '../agent-overview/agent-sign-in-flights';
import { HermesSignIn } from '../agent-overview/hermes-sign-in';
import { createAgentCredentialStores } from '../agent-overview/secret-store-agent-credentials';
import { onSignInRefused } from '../agent-overview/sign-in-refusals';
import type { AgentWorkHandlerDeps } from '../agent-work/agent-work-handlers';
import type { AgentWorkFactories } from '../agent-work/agent-work-sources';
import { JsonFile } from '../storage/json-file';
import { createAgentWork } from './agent-work';

export interface AgentOverviewInput {
  readonly configFile: string;
  readonly secrets: SecretStore;
  readonly deviceSettings: DeviceSettingsStore;
  readonly opener: UrlOpener;
  readonly timers: Timers;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly workFactories?: AgentWorkFactories;
}

export interface AgentOverviewModule {
  readonly handlers: AgentOverviewHandlerDeps;
  readonly work: AgentWorkHandlerDeps;
  readonly changes: EventHub<AgentOverviewEvent>;
  isOpen(run: AgentRun): boolean;
  start(): Promise<void>;
  close(): Promise<void>;
}

export const createAgentOverview = (input: AgentOverviewInput): AgentOverviewModule => {
  const now = () => input.clock.now();
  const logger = input.logger.child({ component: 'agent-overview' });
  const transport = new NodeHttpTransport();
  const credentials = createAgentCredentialStores(input.secrets);
  const config = new AgentConfigStore(
    new JsonFile(input.configFile, StoredAgentOverviewConfigSchema),
  );
  const gate = new AgentOverviewGate(input.deviceSettings);
  const flights = new AgentSignInFlights();
  const hermesSession = new HermesSession(credentials.hermes);
  const overview = new AgentOverviewService({
    deviceSettings: input.deviceSettings,
    loadSources: async () =>
      createAgentSources({
        config: await config.get(),
        transport,
        t3Credentials: credentials.t3,
        hermesSession,
        now,
      }),
    collector: new AgentSourceCollector({
      now,
      onUnexpected: (source, error) => {
        logger.warn('Agent source failed unexpectedly', { source, error });
      },
    }),
    timers: input.timers,
    now,
    logger,
  });
  const work = createAgentWork({
    config,
    gate,
    deviceSettings: input.deviceSettings,
    transport,
    hermesSession,
    overview,
    signInRefused: (source) => {
      overview.refuseSignIn(source);
    },
    timers: input.timers,
    now,
    logger: input.logger,
    ...(input.workFactories === undefined ? {} : { factories: input.workFactories }),
  });
  const setup = new AgentSetupService({
    config,
    credentials,
    overview: {
      latest: () => overview.latest(),
      reload: (source) => {
        work.renew(source);
        return overview.reload(source);
      },
    },
    gate,
    t3SignIn: new T3SignIn(transport, now),
    hermesSignIn: new HermesSignIn(transport, input.opener),
    hermesSession,
    flights,
    clock: input.clock,
  });
  let stopListening = (): void => undefined;
  return {
    handlers: { gate, overview, setup },
    work: work.handlers,
    changes: overview.changes,
    isOpen: (run) => run.work !== null && work.isOpen(run.work),
    start: () => {
      gate.start();
      work.start();
      stopListening = onSignInRefused(overview.changes, (source) => {
        work.recheckSignIn(source);
      });
      return overview.start();
    },
    close: async () => {
      stopListening();
      work.close();
      gate.stop();
      await flights.shutdown();
      await overview.stop();
      await hermesSession.settled();
    },
  };
};
