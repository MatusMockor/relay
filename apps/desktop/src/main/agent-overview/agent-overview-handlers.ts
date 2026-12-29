import { streamHub } from '@relay/local-runtime';
import type { IpcInvokeHandlers, IpcStreamHandlers } from '@relay/local-runtime/ipc';
import type { AgentOverviewEvent } from '@relay/shared/domain';
import type { AgentOverviewService } from './agent-overview-service';
import type { AgentSetupService } from './agent-setup-service';

const MAX_BUFFERED_EVENTS = 50;

export interface AgentOverviewHandlerDeps {
  readonly overview: AgentOverviewService;
  readonly setup: AgentSetupService;
}

const events = (overview: AgentOverviewService, signal: AbortSignal) =>
  streamHub(overview.changes, signal, MAX_BUFFERED_EVENTS, () =>
    overview.latest().map((snapshot): AgentOverviewEvent => ({ type: 'source.changed', snapshot })),
  );

async function* view(
  overview: AgentOverviewService,
  signal: AbortSignal,
): AsyncGenerator<AgentOverviewEvent> {
  const hide = overview.show();
  try {
    yield* events(overview, signal);
  } finally {
    hide();
  }
}

export const createAgentOverviewInvokeHandlers = ({
  overview,
  setup,
}: AgentOverviewHandlerDeps): IpcInvokeHandlers => ({
  'local.agents.snapshot': () => overview.snapshot(),
  'local.agents.refresh': () => overview.refresh(),
  'local.agents.setup': () => setup.read(),
  'local.agents.configure': (change) => setup.configure(change),
  'local.agents.signIn': (input) => setup.signIn(input),
  'local.agents.signOut': ({ source }) => setup.signOut(source),
});

export const createAgentOverviewStreamHandlers = ({
  overview,
}: AgentOverviewHandlerDeps): IpcStreamHandlers => ({
  'local.agents.events': (_input, signal) => events(overview, signal),
  'local.agents.view': (_input, signal) => view(overview, signal),
});
