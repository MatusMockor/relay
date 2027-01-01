import type { AgentWorld } from '../agents/agent-world';
import type { GuardedSession } from '../scenarios/guarded-run';
import type { WriteLedger } from './write-ledger';

export interface WorkContext extends GuardedSession {
  readonly agents: AgentWorld;
  readonly ledger: WriteLedger;
}

export type WorkStep = (context: WorkContext) => Promise<void>;
