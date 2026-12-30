import { useThreadDetail } from '@relay/client/react';
import type { ChatConversationId, ThreadId } from '@relay/shared';
import { type Folder, INBOX } from '../../state/folders';
import { conversationKey } from '../../state/open-item';
import { type UiState, useUiStore } from '../../state/ui-store';
import { useSourceTitle } from '../sources/use-source-title';

export interface ChatContext {
  readonly key: string;
  readonly threadId: ThreadId | null;
  readonly label: string;
}

const MAILBOX: ChatContext = { key: 'mailbox', threadId: null, label: 'Celá schránka' };

const threadKey = (threadId: ThreadId): string => `thread:${threadId}`;

const shownConversation = (
  opened: ChatConversationId | null,
  folder: Folder,
): ChatConversationId | null =>
  opened ?? (folder.kind === 'chatConversation' ? folder.conversationId : null);

export const openChatKey = ({
  openThreadId,
  openConversationId,
  folder,
}: Pick<UiState, 'openThreadId' | 'openConversationId' | 'folder'>): string => {
  if (openThreadId !== null) {
    return threadKey(openThreadId);
  }
  const conversationId = shownConversation(openConversationId, folder);
  return conversationId === null ? MAILBOX.key : conversationKey(conversationId);
};

export const useChatContext = (): ChatContext => {
  const threadId = useUiStore((state) => state.openThreadId);
  const conversationId = useUiStore((state) =>
    shownConversation(state.openConversationId, state.folder),
  );
  const subject = useThreadDetail(threadId).data?.thread.subject;
  const source = useSourceTitle(
    conversationId === null ? INBOX : { kind: 'chatConversation', conversationId },
  );
  if (threadId !== null) {
    return { key: threadKey(threadId), threadId, label: subject ?? 'Vlákno' };
  }
  if (conversationId === null) {
    return MAILBOX;
  }
  return {
    key: conversationKey(conversationId),
    threadId: null,
    label: `${MAILBOX.label} · ${source?.label ?? 'Konverzácia'}`,
  };
};
