import type { TimerHandle, Timers } from '@relay/local-runtime';
import {
  type AgentOverview,
  type AgentWorkDetail,
  agentWorkKeyOf,
  type AgentWorkRef,
  type AgentWorkSourceKind,
} from '@relay/shared/domain';

export const SECOND_LOOK_MS = 2_000;

export interface ListedRunsDeps {
  readonly latest: () => AgentOverview;
  readonly refresh: (source: AgentWorkSourceKind) => Promise<void>;
  readonly timers: Timers;
}

type ShownState = Pick<AgentWorkDetail, 'ref' | 'state'>;

interface Shown {
  readonly facts: string;
  readonly state: ShownState['state'];
}

const factsOf = (detail: AgentWorkDetail): string =>
  JSON.stringify([
    detail.title,
    detail.state,
    detail.ending,
    detail.working,
    detail.workingRuns,
    detail.requests.map(({ id }) => id),
  ]);

export class ListedRuns {
  private readonly shown = new Map<string, Shown>();
  private readonly looks = new Map<string, TimerHandle>();

  constructor(private readonly deps: ListedRunsDeps) {}

  follow(detail: AgentWorkDetail): void {
    const key = agentWorkKeyOf(detail.ref);
    const before = this.shown.get(key);
    const facts = factsOf(detail);
    this.shown.set(key, { facts, state: detail.state });
    const isSettled = before === undefined ? this.agrees(detail) : before.facts === facts;
    if (!isSettled) {
      void this.refresh(detail);
    }
  }

  leave(ref: AgentWorkRef): void {
    const key = agentWorkKeyOf(ref);
    this.shown.delete(key);
    this.cancelLook(key);
  }

  private async refresh({ ref, state }: ShownState): Promise<void> {
    const key = agentWorkKeyOf(ref);
    this.cancelLook(key);
    await this.deps.refresh(ref.source);
    if (this.shown.get(key)?.state !== state || this.agrees({ ref, state })) {
      return;
    }
    this.cancelLook(key);
    this.looks.set(
      key,
      this.deps.timers.after(SECOND_LOOK_MS, () => {
        this.looks.delete(key);
        void this.deps.refresh(ref.source);
      }),
    );
  }

  private agrees({ ref, state }: ShownState): boolean {
    const key = agentWorkKeyOf(ref);
    const listed = this.deps
      .latest()
      .flatMap(({ runs }) => runs)
      .filter(({ work }) => work !== null && agentWorkKeyOf(work) === key);
    return listed.length === 0 || listed.some((run) => run.state === state);
  }

  private cancelLook(key: string): void {
    this.looks.get(key)?.cancel();
    this.looks.delete(key);
  }
}
