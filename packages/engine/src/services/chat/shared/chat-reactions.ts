import type { ChatExternalId, ChatReaction } from '@relay/shared/domain';

export interface ChatReactionChange {
  readonly name: string;
  readonly memberId: ChatExternalId;
  readonly active: boolean;
  readonly selfMemberId: ChatExternalId;
}

const added = (reaction: ChatReaction, change: ChatReactionChange): ChatReaction => {
  if (reaction.memberIds.includes(change.memberId)) {
    return reaction;
  }
  return {
    ...reaction,
    count: reaction.count + 1,
    mine: reaction.mine || change.memberId === change.selfMemberId,
    memberIds: [...reaction.memberIds, change.memberId],
  };
};

const removed = (reaction: ChatReaction, change: ChatReactionChange): ChatReaction => {
  if (!reaction.memberIds.includes(change.memberId)) {
    return reaction;
  }
  return {
    ...reaction,
    count: Math.max(0, reaction.count - 1),
    mine: reaction.mine && change.memberId !== change.selfMemberId,
    memberIds: reaction.memberIds.filter((id) => id !== change.memberId),
  };
};

export const withReaction = (
  reactions: readonly ChatReaction[],
  change: ChatReactionChange,
): ChatReaction[] => {
  const known = reactions.some(({ name }) => name === change.name);
  const apply = change.active ? added : removed;
  const base =
    known || !change.active
      ? reactions
      : [...reactions, { name: change.name, count: 0, mine: false, memberIds: [] }];
  return base
    .map((reaction) => (reaction.name === change.name ? apply(reaction, change) : reaction))
    .filter(({ count }) => count > 0);
};
