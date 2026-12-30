import type { ChatHandlerDeps, IpcInvokeHandlers } from '@relay/local-runtime/ipc';
import {
  AGENT_SOURCE_KEYS,
  type AgentSourceKind,
  isAgentSourceConnected,
  type SourceKey,
} from '@relay/shared/domain';
import type { AgentOverviewHandlerDeps } from '../agent-overview/agent-overview-handlers';

export interface SourceSetupHandlerDeps {
  readonly chat: Pick<ChatHandlerDeps, 'services'> | undefined;
  readonly agentOverview: Pick<AgentOverviewHandlerDeps, 'setup'> | undefined;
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

export const createSourceSetupHandlers = (deps: SourceSetupHandlerDeps): IpcInvokeHandlers => ({
  'local.sources.setUp': async () =>
    (await Promise.all([chatSources(deps), agentSources(deps)])).flat(),
});
