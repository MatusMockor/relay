import type { ChatReaction } from '@relay/shared';

const MAX_NAMES = 12;

export const reactionPeople = (
  reaction: ChatReaction,
  memberName: (memberId: string) => string | null,
  selfMemberId: string,
): string => {
  const others = reaction.memberIds
    .filter((id) => id !== selfMemberId)
    .map(memberName)
    .filter((name) => name !== null)
    .slice(0, MAX_NAMES);
  const names = reaction.mine ? ['Ty', ...others] : others;
  const missing = reaction.count - names.length;
  if (names.length === 0) {
    return String(reaction.count);
  }
  return missing > 0 ? `${names.join(', ')} a ďalší (${String(missing)})` : names.join(', ');
};
