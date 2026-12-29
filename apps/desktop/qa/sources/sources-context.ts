import type { AgentWorld } from '../agents/agent-world';
import type { MailUser } from '../greenmail/mail-user';
import type { GuardClient } from '../guard/guard-client';
import type { AppSession } from '../scenarios/app-session';
import type { StepRecorder } from '../scenarios/scenario-steps';
import type { SlackWorld } from '../slack/slack-world';

export interface SourcesContext extends AppSession {
  readonly user: MailUser;
  readonly slack: SlackWorld;
  readonly agents: AgentWorld;
  readonly guard: GuardClient;
  readonly check: StepRecorder;
}
