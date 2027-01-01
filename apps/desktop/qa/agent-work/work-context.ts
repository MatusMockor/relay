import type { AgentWorld } from '../agents/agent-world';
import type { GuardedSession } from '../scenarios/guarded-run';

export interface WorkContext extends GuardedSession {
  readonly agents: AgentWorld;
}

export type WorkStep = (context: WorkContext) => Promise<void>;
