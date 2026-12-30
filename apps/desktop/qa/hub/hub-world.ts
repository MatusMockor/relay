import type { AgentWorld } from '../agents/agent-world';
import { startAgentWorld } from '../agents/agent-world';
import { smallInbox } from '../seed/small-inbox';
import { MAREK, OWNER, PETRA } from '../slack/slack-people';
import { CHANNEL_ID, DIRECT_ID } from '../slack/slack-seed';
import { type SlackWorld, startSlackWorld } from '../slack/slack-world';

export interface HubWorld {
  readonly slack: SlackWorld;
  readonly agents: AgentWorld;
}

export const MENTION = 'pozrieš sa pred vydaním na opakovanú platbu?';
export const DIRECT = 'Stihneme dnes prejsť návrh filtrov?';

export const THREAD_MENTION = 'stihneš ten export pozrieť ešte dnes?';

export const RUNS = {
  waiting: 'Ktorú verziu API použiť?',
  approval: 'Schváliť návrh rozpočtu',
  failed: 'Aktualizácia závislostí',
  finished: 'Refaktor nastavení',
  finishedElsewhere: 'Zhrnutie týždňa',
  working: 'Oprava exportu faktúr',
} as const;

export const UNREAD_MAIL = 'Ďakujem za stretnutie';
export const READ_MAIL = 'Dovolenka v decembri';

export const COUNTED = [MENTION, DIRECT, RUNS.waiting, RUNS.approval, RUNS.failed] as const;

const MINUTE = 60;

const secondsAgo = (seconds: number): string =>
  `${String(Math.floor(Date.now() / 1_000) - seconds)}.000100`;

const readUntilNow = ({ acme, beta }: SlackWorld): void => {
  [...acme.conversations, ...beta.conversations].forEach((conversation) => {
    Object.assign(conversation, { last_read: secondsAgo(20 * MINUTE) });
  });
};

const leaveUnread = ({ acme }: SlackWorld): void => {
  acme.messages.get(CHANNEL_ID)?.push({
    type: 'message',
    ts: secondsAgo(3 * MINUTE),
    user: MAREK,
    text: `<@${OWNER}> ${MENTION}`,
  });
  acme.messages.get(DIRECT_ID)?.push({
    type: 'message',
    ts: secondsAgo(5 * MINUTE),
    user: PETRA,
    text: DIRECT,
  });
};

export const startHubWorld = async (): Promise<HubWorld> => {
  const [slack, agents] = await Promise.all([startSlackWorld(), startAgentWorld()]);
  readUntilNow(slack);
  leaveUnread(slack);
  return { slack, agents };
};

export const closeHubWorld = async ({ slack, agents }: HubWorld): Promise<void> => {
  await Promise.all([slack.close(), agents.close()]);
};

export const hubMail = smallInbox;
