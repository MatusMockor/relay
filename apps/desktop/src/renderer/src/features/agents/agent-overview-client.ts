import { MailClientError } from '@relay/client';
import type {
  AgentConfigChange,
  AgentOverview,
  AgentOverviewEvent,
  AgentOverviewSetup,
  AgentSignInInput,
  IpcResult,
  RelayBridge,
  SignInAgentSource,
} from '@relay/shared';

type OverviewListener = (event: AgentOverviewEvent) => void;

export interface AgentOverviewClient {
  snapshot(): Promise<AgentOverview>;
  refresh(): Promise<AgentOverview>;
  watch(listener: OverviewListener, onClosed: () => void): () => void;
  follow(listener: OverviewListener, onClosed: () => void): () => void;
  setup(): Promise<AgentOverviewSetup>;
  configure(change: AgentConfigChange): Promise<AgentOverviewSetup>;
  signIn(input: AgentSignInInput): Promise<AgentOverviewSetup>;
  signOut(source: SignInAgentSource): Promise<AgentOverviewSetup>;
}

const unwrap = async <T>(result: Promise<IpcResult<T>>): Promise<T> => {
  const settled = await result;
  if (!settled.ok) {
    throw new MailClientError(settled.error);
  }
  return settled.data;
};

export const createAgentOverviewClient = (bridge: RelayBridge): AgentOverviewClient => ({
  snapshot: () => unwrap(bridge.invoke('local.agents.snapshot')),
  refresh: () => unwrap(bridge.invoke('local.agents.refresh')),
  watch: (listener, onClosed) =>
    bridge.subscribe('local.agents.view', {
      onEvent: listener,
      onEnd: onClosed,
      onError: onClosed,
    }),
  follow: (listener, onClosed) =>
    bridge.subscribe('local.agents.events', {
      onEvent: listener,
      onEnd: onClosed,
      onError: onClosed,
    }),
  setup: () => unwrap(bridge.invoke('local.agents.setup')),
  configure: (change) => unwrap(bridge.invoke('local.agents.configure', change)),
  signIn: (input) => unwrap(bridge.invoke('local.agents.signIn', input)),
  signOut: (source) => unwrap(bridge.invoke('local.agents.signOut', { source })),
});
