import type { StubAiCli } from '../ai/stub-ai-cli';
import type { MailUser } from '../greenmail/mail-user';
import type { AppSession } from '../scenarios/app-session';
import type { StepRecorder } from '../scenarios/scenario-steps';
import type { SlackWorld } from '../slack/slack-world';

export interface SelectionContext extends AppSession {
  readonly user: MailUser;
  readonly slack: SlackWorld;
  readonly ai: StubAiCli;
  readonly check: StepRecorder;
}
