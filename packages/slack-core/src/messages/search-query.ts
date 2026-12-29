import type { ChatSearchPlace } from '@relay/engine';

const modifierOf = ({ kind, name, memberId }: ChatSearchPlace): string | null => {
  if (kind === 'direct') {
    return memberId === null ? null : `in:<@${memberId}>`;
  }
  return kind === 'group' ? null : `in:${name}`;
};

export const searchQueryOf = (query: string, within: ChatSearchPlace | null): string => {
  const modifier = within === null ? null : modifierOf(within);
  return modifier === null ? query : `${query} ${modifier}`;
};
