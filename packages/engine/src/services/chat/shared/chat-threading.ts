import { type ChatTs, compareChatTs } from '@relay/shared/domain';

export interface ThreadedMessage {
  readonly ts: ChatTs;
  readonly threadTs: ChatTs | null;
  readonly alsoInChannel: boolean;
}

export const isThreadReply = (message: Pick<ThreadedMessage, 'ts' | 'threadTs'>): boolean =>
  message.threadTs !== null && message.threadTs !== message.ts;

export const isInChannel = (message: ThreadedMessage): boolean =>
  !isThreadReply(message) || message.alsoInChannel;

export const byChatTs = (left: { readonly ts: ChatTs }, right: { readonly ts: ChatTs }): number =>
  compareChatTs(left.ts, right.ts);
