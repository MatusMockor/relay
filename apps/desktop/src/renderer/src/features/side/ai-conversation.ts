import { CHAT_QUOTE_LIMIT } from '@relay/shared';
import type { ChatTurn } from './chat-turn';
import { type AnswerCitation, type Citation, citationKey } from './citation/citation';

export interface SideThread {
  readonly citation: AnswerCitation;
  readonly draft: string;
  readonly turns: readonly ChatTurn[];
}

export interface AiConversation {
  readonly turns: readonly ChatTurn[];
  readonly draft: string;
  readonly citations: readonly Citation[];
  readonly aside: SideThread | null;
  readonly queued: string | null;
}

export type TurnPatch = (turn: ChatTurn) => Partial<ChatTurn>;

export const EMPTY_CONVERSATION: AiConversation = {
  turns: [],
  draft: '',
  citations: [],
  aside: null,
  queued: null,
};

export const allTurns = ({ turns, aside }: AiConversation): readonly ChatTurn[] => [
  ...turns,
  ...(aside?.turns ?? []),
];

const patched = (turns: readonly ChatTurn[], id: number, patch: TurnPatch): readonly ChatTurn[] =>
  turns.map((turn) => (turn.id === id ? { ...turn, ...patch(turn) } : turn));

export const withPatchedTurn = (
  conversation: AiConversation,
  id: number,
  patch: TurnPatch,
): AiConversation => ({
  ...conversation,
  turns: patched(conversation.turns, id, patch),
  aside:
    conversation.aside === null
      ? null
      : { ...conversation.aside, turns: patched(conversation.aside.turns, id, patch) },
});

export const withCitation = (
  citations: readonly Citation[],
  citation: Citation,
): readonly Citation[] => {
  const known = citations.some((item) => citationKey(item) === citationKey(citation));
  return known || citations.length >= CHAT_QUOTE_LIMIT ? citations : [...citations, citation];
};

export const withoutCitation = (
  citations: readonly Citation[],
  citation: Citation,
): readonly Citation[] => citations.filter((item) => citationKey(item) !== citationKey(citation));
