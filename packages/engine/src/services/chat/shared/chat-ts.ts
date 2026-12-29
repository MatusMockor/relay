import { type ChatTs, ChatTsSchema, compareChatTs } from '@relay/shared/domain';

const MICROS_PER_MILLI = 1_000;
const MICROS_PER_SECOND = 1_000_000;

const formatChatTs = (seconds: number, micros: number): ChatTs =>
  ChatTsSchema.parse(`${String(seconds).padStart(10, '0')}.${String(micros).padStart(6, '0')}`);

export const chatTsOf = (date: Date): ChatTs => {
  const time = date.getTime();
  return formatChatTs(Math.floor(time / 1_000), (time % 1_000) * MICROS_PER_MILLI);
};

export const followingChatTs = (ts: ChatTs): ChatTs => {
  const [seconds = '0', micros = '0'] = ts.split('.');
  const next = Number(micros) + 1;
  if (next < MICROS_PER_SECOND) {
    return formatChatTs(Number(seconds), next);
  }
  return formatChatTs(Number(seconds) + 1, 0);
};

export const precedingChatTs = (ts: ChatTs): ChatTs => {
  const [seconds = '0', micros = '0'] = ts.split('.');
  if (Number(micros) > 0) {
    return formatChatTs(Number(seconds), Number(micros) - 1);
  }
  if (Number(seconds) === 0) {
    return ts;
  }
  return formatChatTs(Number(seconds) - 1, MICROS_PER_SECOND - 1);
};

export const laterChatTs = (left: ChatTs | null, right: ChatTs | null): ChatTs | null => {
  if (left === null) {
    return right;
  }
  if (right === null) {
    return left;
  }
  return compareChatTs(left, right) >= 0 ? left : right;
};

export const newestTsOf = (messages: readonly { readonly ts: ChatTs }[]): ChatTs | null =>
  messages.reduce<ChatTs | null>((newest, { ts }) => laterChatTs(newest, ts), null);

export const oldestTsOf = (messages: readonly { readonly ts: ChatTs }[]): ChatTs | null =>
  messages.reduce<ChatTs | null>(
    (oldest, { ts }) => (oldest === null || compareChatTs(ts, oldest) < 0 ? ts : oldest),
    null,
  );
