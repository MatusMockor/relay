import type { AgentWorld } from '../agents/agent-world';
import type { MailUser } from '../greenmail/mail-user';
import type { GuardedSession } from '../scenarios/guarded-run';
import type { SlackWorld } from '../slack/slack-world';

export interface HubContext extends GuardedSession {
  readonly user: MailUser;
  readonly slack: SlackWorld;
  readonly agents: AgentWorld;
}
