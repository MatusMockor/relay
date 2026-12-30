import { create } from 'zustand';
import type { ModelChoice } from '../ai/model-choice/model-choice';
import {
  type AiConversation,
  allTurns,
  EMPTY_CONVERSATION,
  type SideThread,
  type TurnPatch,
  withCitation,
  withoutCitation,
  withPatchedTurn,
} from './ai-conversation';
import { stopRun } from './chat-runs';
import { type ChatTurn, FRESH_PROGRESS } from './chat-turn';
import type { AnswerCitation, Citation } from './citation/citation';

interface ChatState {
  readonly conversations: Readonly<Record<string, AiConversation>>;
  readonly choice: ModelChoice | null;
}

export const useChat = create<ChatState>(() => ({ conversations: {}, choice: null }));

export const useConversation = (key: string): AiConversation =>
  useChat((state) => state.conversations[key] ?? EMPTY_CONVERSATION);

export const conversationOf = (key: string): AiConversation =>
  useChat.getState().conversations[key] ?? EMPTY_CONVERSATION;

const change = (
  key: string,
  patch: (conversation: AiConversation) => Partial<AiConversation>,
): void => {
  useChat.setState(({ conversations }) => {
    const conversation = conversations[key] ?? EMPTY_CONVERSATION;
    return {
      conversations: { ...conversations, [key]: { ...conversation, ...patch(conversation) } },
    };
  });
};

const changeAside = (key: string, patch: (aside: SideThread) => Partial<SideThread>): void => {
  change(key, ({ aside }) => (aside === null ? {} : { aside: { ...aside, ...patch(aside) } }));
};

const stopAll = (turns: readonly ChatTurn[]): void => {
  turns.forEach((turn) => {
    stopRun(turn.id);
  });
};

export const resetChat = (): void => {
  Object.values(useChat.getState().conversations).forEach((conversation) => {
    stopAll(allTurns(conversation));
  });
  useChat.setState({ conversations: {}, choice: null });
};

export const startNewConversation = (key: string): void => {
  const conversation = conversationOf(key);
  stopAll(allTurns(conversation));
  change(key, () => ({ ...EMPTY_CONVERSATION, draft: conversation.draft }));
};

export const setChatChoice = (choice: ModelChoice): void => {
  useChat.setState({ choice });
};

export const setChatDraft = (key: string, draft: string): void => {
  change(key, () => ({ draft }));
};

export const addCitation = (key: string, citation: Citation): void => {
  change(key, ({ citations }) => ({ citations: withCitation(citations, citation) }));
};

export const removeCitation = (key: string, citation: Citation): void => {
  change(key, ({ citations }) => ({ citations: withoutCitation(citations, citation) }));
};

export const clearCitations = (key: string): void => {
  change(key, () => ({ citations: [] }));
};

export const addTurn = (key: string, turn: ChatTurn): void => {
  change(key, ({ turns }) => ({ turns: [...turns, turn], queued: null }));
};

export const queueQuestion = (key: string, question: string): void => {
  change(key, () => ({ queued: question }));
};

export const openAside = (key: string, citation: AnswerCitation): void => {
  stopAll(conversationOf(key).aside?.turns ?? []);
  change(key, () => ({ aside: { citation, draft: '', turns: [] } }));
};

export const closeAside = (key: string): void => {
  stopAll(conversationOf(key).aside?.turns ?? []);
  change(key, () => ({ aside: null }));
};

export const setAsideDraft = (key: string, draft: string): void => {
  changeAside(key, () => ({ draft }));
};

export const addAsideTurn = (key: string, turn: ChatTurn): void => {
  changeAside(key, ({ turns }) => ({ draft: '', turns: [...turns, turn] }));
};

export const updateTurn = (id: number, patch: TurnPatch): void => {
  useChat.setState(({ conversations }) => {
    const found = Object.entries(conversations).find(([, conversation]) =>
      allTurns(conversation).some((turn) => turn.id === id),
    );
    if (found === undefined) {
      return {};
    }
    const [key, conversation] = found;
    return { conversations: { ...conversations, [key]: withPatchedTurn(conversation, id, patch) } };
  });
};

export const restartTurn = (id: number): void => {
  updateTurn(id, () => FRESH_PROGRESS);
};

const CANCELLED = 'Zrušené';
const TASK_CANCELLED = 'Zrušené, úloha sa už mohla vytvoriť';

export const cancelTurn = (id: number): void => {
  stopRun(id);
  updateTurn(id, ({ status, input }) =>
    status === 'running'
      ? { status: 'cancelled', foot: input.kind === 'createTask' ? TASK_CANCELLED : CANCELLED }
      : {},
  );
};
