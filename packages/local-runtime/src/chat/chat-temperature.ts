import type { ChatConversation, ChatConversationId } from '@relay/shared/domain';
import type { ChatCadence, ChatTemperature } from './chat-cadence';

export interface RankedConversation {
  readonly conversation: ChatConversation;
  readonly temperature: ChatTemperature;
}

const latestTime = ({ latest }: ChatConversation): number =>
  latest === null ? 0 : Date.parse(latest.sentAt);

const isPersonal = ({ kind }: ChatConversation): boolean => kind === 'direct' || kind === 'group';

export const rankConversations = (
  conversations: readonly ChatConversation[],
  openedAt: ReadonlyMap<ChatConversationId, number>,
  now: number,
  cadence: ChatCadence,
): RankedConversation[] => {
  const openedTime = ({ id }: ChatConversation): number => {
    const time = openedAt.get(id) ?? 0;
    return time > now - cadence.openedForMs ? time : 0;
  };
  const wanted = (conversation: ChatConversation): ChatTemperature => {
    if (openedTime(conversation) > 0) {
      return 'hot';
    }
    if (conversation.muted) {
      return 'cold';
    }
    const age = now - latestTime(conversation);
    if (isPersonal(conversation) && age < cadence.hotForMs) {
      return 'hot';
    }
    return age < cadence.warmForMs ? 'warm' : 'cold';
  };
  const ordered = [...conversations].sort(
    (left, right) => openedTime(right) - openedTime(left) || latestTime(right) - latestTime(left),
  );
  const hot = ordered.filter((conversation) => wanted(conversation) === 'hot');
  const warm = ordered.filter((conversation) => wanted(conversation) === 'warm');
  const kept = new Set(hot.slice(0, cadence.hotLimit));
  const next = [...hot.slice(cadence.hotLimit), ...warm];
  const tepid = new Set(next.slice(0, cadence.warmLimit));
  const rest = ordered.filter(
    (conversation) => !kept.has(conversation) && !tepid.has(conversation),
  );
  return [
    ...[...kept].map((conversation) => ({ conversation, temperature: 'hot' as const })),
    ...[...tepid].map((conversation) => ({ conversation, temperature: 'warm' as const })),
    ...rest.map((conversation) => ({ conversation, temperature: 'cold' as const })),
  ];
};
