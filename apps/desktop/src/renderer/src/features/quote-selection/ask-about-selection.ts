import { CHAT_QUOTE_LIMIT, CHAT_QUOTE_TEXT_MAX } from '@relay/shared';
import { useUiStore } from '../../state/ui-store';
import { openRight } from '../mail/navigation';
import { addCitation, conversationOf } from '../side/chat-store';
import { openChatKey } from '../side/use-chat-context';
import { hideSelection, useSelectionStore } from './selection-store';
import { citationOfSelection } from './source-selection';

const TEXT_LIMIT = new Intl.NumberFormat('sk-SK').format(CHAT_QUOTE_TEXT_MAX);

export const askProblem = (text: string, cited: number): string | null => {
  if (text.length > CHAT_QUOTE_TEXT_MAX) {
    return `Označ najviac ${TEXT_LIMIT} znakov`;
  }
  return cited >= CHAT_QUOTE_LIMIT
    ? `Najviac ${String(CHAT_QUOTE_LIMIT)} citácií v jednej otázke`
    : null;
};

export const askAboutSelection = (): void => {
  const { selected } = useSelectionStore.getState();
  const key = openChatKey(useUiStore.getState());
  if (
    selected === null ||
    askProblem(selected.text, conversationOf(key).citations.length) !== null
  ) {
    return;
  }
  addCitation(key, citationOfSelection(selected));
  hideSelection();
  openRight('ai');
  setTimeout(() => document.getElementById('chat-q')?.focus(), 0);
};
