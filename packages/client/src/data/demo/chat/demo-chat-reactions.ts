import type { ChatMessage, ChatReaction } from '@relay/shared';

const reactionOf = (name: string, memberIds: readonly string[], selfId: string): ChatReaction => ({
  name,
  count: memberIds.length,
  mine: memberIds.includes(selfId),
  memberIds: [...memberIds],
});

export const toggleDemoReaction = (
  message: ChatMessage,
  name: string,
  active: boolean,
  selfId: string,
): ChatReaction[] => {
  const known = message.reactions.some((reaction) => reaction.name === name);
  const listed = known ? message.reactions : [...message.reactions, reactionOf(name, [], selfId)];
  return listed
    .map((reaction) => {
      if (reaction.name !== name) {
        return reaction;
      }
      const others = reaction.memberIds.filter((id) => id !== selfId);
      return reactionOf(name, active ? [...others, selfId] : others, selfId);
    })
    .filter((reaction) => reaction.count > 0);
};
