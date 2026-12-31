import {
  AGENT_SOURCE_KEYS,
  type AgentOverviewSetup,
  type AgentSourceKind,
  isAgentSourceConnected,
  type SourceKey,
} from '@relay/shared/domain';

export interface SourceSetupHandlerDeps {
  readonly chat:
    | { readonly services: { readonly connections: { list(): Promise<readonly unknown[]> } } }
    | undefined;
  readonly agentOverview: { readonly setup: { read(): Promise<AgentOverviewSetup> } } | undefined;
  readonly discordLaunch: { readonly launch: { isSetUp(): Promise<boolean> } } | undefined;
}

const chatSources = async ({ chat }: SourceSetupHandlerDeps): Promise<SourceKey[]> => {
  const connections = (await chat?.services.connections.list()) ?? [];
  return connections.length > 0 ? ['slack'] : [];
};

const agentSources = async ({
  agentOverview,
}: SourceSetupHandlerDeps): Promise<AgentSourceKind[]> => {
  const setup = await agentOverview?.setup.read();
  return setup === undefined
    ? []
    : AGENT_SOURCE_KEYS.filter((source) => isAgentSourceConnected(setup, source));
};

const discordSources = async ({ discordLaunch }: SourceSetupHandlerDeps): Promise<SourceKey[]> => {
  const isSetUp = (await discordLaunch?.launch.isSetUp()) ?? false;
  return isSetUp ? ['discord'] : [];
};

export const createSourceSetupHandlers = (deps: SourceSetupHandlerDeps) => ({
  'local.sources.setUp': async (): Promise<SourceKey[]> =>
    (await Promise.all([chatSources(deps), discordSources(deps), agentSources(deps)])).flat(),
});
