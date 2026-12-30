import { streamHub } from '@relay/local-runtime';
import type { IpcInvokeHandlers, IpcStreamHandlers } from '@relay/local-runtime/ipc';
import type { AgentOverviewEvent } from '@relay/shared/domain';
import type { AgentOverviewGate } from './agent-overview-gate';
import type { AgentOverviewService } from './agent-overview-service';
import type { AgentSetupService } from './agent-setup-service';

const MAX_BUFFERED_EVENTS = 50;

export interface AgentOverviewHandlerDeps {
  readonly gate: AgentOverviewGate;
  readonly overview: AgentOverviewService;
  readonly setup: AgentSetupService;
}

type EventStream = (signal: AbortSignal) => AsyncGenerator<AgentOverviewEvent>;

const whileEnabled = async function* (
  gate: AgentOverviewGate,
  signal: AbortSignal,
  open: EventStream,
): AsyncGenerator<AgentOverviewEvent> {
  const period = gate.enabledPeriod();
  await gate.assertEnabled();
  yield* open(AbortSignal.any([signal, period]));
  if (!signal.aborted) {
    yield { type: 'reset' };
  }
};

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
  gate,
  overview,
  setup,
}: AgentOverviewHandlerDeps): IpcInvokeHandlers => {
  const guarded =
    <Input, Output>(work: (input: Input) => Promise<Output>) =>
    async (input: Input): Promise<Output> => {
      await gate.assertEnabled();
      return work(input);
    };
  return {
    'local.agents.snapshot': guarded(() => overview.snapshot()),
    'local.agents.refresh': guarded(() => overview.refresh()),
    'local.agents.setup': guarded(() => setup.read()),
    'local.agents.configure': guarded((change) => setup.configure(change)),
    'local.agents.signIn': guarded((input) => setup.signIn(input)),
    'local.agents.signOut': guarded(({ source }) => setup.signOut(source)),
  };
};

export const createAgentOverviewStreamHandlers = ({
  gate,
  overview,
}: AgentOverviewHandlerDeps): IpcStreamHandlers => ({
  'local.agents.events': (_input, signal) =>
    whileEnabled(gate, signal, (open) => events(overview, open)),
  'local.agents.view': (_input, signal) =>
    whileEnabled(gate, signal, (open) => view(overview, open)),
});
