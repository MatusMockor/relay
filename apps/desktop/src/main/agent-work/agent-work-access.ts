import type { AgentWorkSource } from '@relay/agent-overview';
import type { AgentWorkSourceKind } from '@relay/shared/domain';
import type { AgentOverviewGate } from '../agent-overview/agent-overview-gate';
import { problemOf } from './agent-work-failures';
import type { AgentWorkSources } from './agent-work-sources';

export interface EnteredSource<Kind extends AgentWorkSourceKind = AgentWorkSourceKind> {
  readonly source: AgentWorkSource<Kind>;
  readonly signal: AbortSignal;
  readonly identity: string;
}

export type VisibleGate = Pick<AgentOverviewGate, 'assertVisible' | 'visiblePeriod'>;

export class AgentWorkAccess {
  constructor(
    private readonly gate: VisibleGate,
    private readonly sources: Pick<AgentWorkSources, 'open' | 'identity' | 'lifetime'>,
    private readonly signInRefused: (kind: AgentWorkSourceKind) => void = () => undefined,
  ) {}

  async enter<Kind extends AgentWorkSourceKind>(kind: Kind): Promise<EnteredSource<Kind>> {
    const period = this.gate.visiblePeriod(kind);
    await this.gate.assertVisible(kind);
    const { source, lifetime, identity } = await this.sources.open(kind);
    return { source, signal: AbortSignal.any([period, lifetime]), identity };
  }

  async identity(kind: AgentWorkSourceKind): Promise<string | null> {
    await this.gate.assertVisible(kind);
    return this.sources.identity(kind);
  }

  refuseSignIn(kind: AgentWorkSourceKind): void {
    this.signInRefused(kind);
  }

  observe(kind: AgentWorkSourceKind, failure: unknown): void {
    if (problemOf(failure).code === 'signInRequired') {
      this.refuseSignIn(kind);
    }
  }

  lifetime(kind: AgentWorkSourceKind): AbortSignal {
    return this.sources.lifetime(kind);
  }
}
