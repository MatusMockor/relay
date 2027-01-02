import type { AgentWorkReply } from '@relay/shared/domain';

interface ReplyFacts {
  readonly isReadOnly: boolean;
  readonly source: string | null;
  readonly isRunning: boolean;
}

export const replyOf = ({ isReadOnly, source, isRunning }: ReplyFacts): AgentWorkReply => {
  if (source === 'cron' && isRunning) {
    return { allowed: false, reason: 'Naplánovaná úloha ešte beží, odpovedať sa dá až potom.' };
  }
  if (source === 'subagent') {
    return { allowed: false, reason: 'Rozhovor pomocného agenta sa dá iba čítať.' };
  }
  if (isReadOnly) {
    return { allowed: false, reason: 'Tento rozhovor sa dá v Hermes iba čítať.' };
  }
  return { allowed: true };
};
