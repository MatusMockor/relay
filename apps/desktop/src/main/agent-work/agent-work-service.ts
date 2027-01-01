import type { AgentWorkSource } from '@relay/agent-overview';
import type {
  AgentWorkEvent,
  AgentWorkRef,
  AgentWorkSourceKind,
  AgentWorkTargets,
} from '@relay/shared/domain';
import type { AgentWorkSources } from './agent-work-sources';

export class AgentWorkService {
  constructor(private readonly sources: AgentWorkSources) {}

  async use<Result>(
    kind: AgentWorkSourceKind,
    work: (source: AgentWorkSource, signal: AbortSignal) => Promise<Result>,
  ): Promise<Result> {
    const { source, lifetime } = await this.sources.open(kind);
    return work(source, lifetime);
  }

  targets(): Promise<AgentWorkTargets> {
    return Promise.resolve({ hermes: null, paperclip: null });
  }

  async *watch(ref: AgentWorkRef, signal: AbortSignal): AsyncGenerator<AgentWorkEvent> {
    const events: AgentWorkEvent[] = [];
    await this.use(ref.source, (source) =>
      source.watch(
        ref,
        (event) => {
          events.push(event);
        },
        signal,
      ),
    );
    yield* events;
  }
}
