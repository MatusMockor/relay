import type { ChatMessage } from '@relay/shared';

export const isThreadReply = ({ ts, threadTs }: ChatMessage): boolean =>
  threadTs !== null && threadTs !== ts;
