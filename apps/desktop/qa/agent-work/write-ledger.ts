import assert from 'node:assert/strict';
import type { AgentWorld } from '../agents/agent-world';

export interface WriteCounts {
  readonly paperclip: number;
  readonly hermes: number;
  readonly t3: number;
}

export class WriteLedger {
  private known: WriteCounts;

  constructor(private readonly agents: AgentWorld) {
    this.known = this.counts;
  }

  get counts(): WriteCounts {
    const { hermes, launcher, paperclip } = this.agents;
    return {
      paperclip: paperclip.writes.length,
      hermes: hermes.writes.length,
      t3: launcher.callsTo('t3_thread_launch').length,
    };
  }

  accept(): void {
    this.known = this.counts;
  }

  assertNothingNew(): void {
    const { known } = this;
    this.accept();
    assert.deepEqual(this.known, known, 'nothing is sent without an explicit act');
  }
}
