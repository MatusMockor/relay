import type { ChatSearchHit } from '@relay/shared';
import { useUiStore } from '../../../state/ui-store';
import { runBackGuards } from '../../mail/back-guards';
import { showConversation } from '../../mail/show-conversation';
import { requestConversation } from '../../messenger/state/conversation-request-store';
import { rememberSearch } from '../recent-searches';
import { closeSearchPalette } from '../search-actions';

export const openChatHit = (
  { conversationId, threadTs, ts }: ChatSearchHit,
  query: string,
): void => {
  rememberSearch(query);
  closeSearchPalette();
  if (useUiStore.getState().reply !== null) {
    runBackGuards();
  }
  requestConversation({
    conversationId,
    threadTs: threadTs === ts ? null : threadTs,
    messageTs: ts,
  });
  showConversation(conversationId);
};
