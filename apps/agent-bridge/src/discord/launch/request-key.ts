import { createHash } from 'node:crypto';
import type { AgentAction, SourceMessage } from '@relay/agent-launch';

export const launchRequestKey = (
  draftId: string,
  action: AgentAction,
  messages: readonly SourceMessage[],
): string =>
  createHash('sha256')
    .update(JSON.stringify(['discord', messages.map(({ id }) => id).sort(), action, draftId]))
    .digest('hex');
