import { useCallback } from 'react';
import { useOpenRun } from '../agents/use-open-run';
import { useMailCommands } from '../mail/MailActionsProvider';
import { openThread } from '../mail/navigation';
import { showConversation } from '../mail/show-conversation';
import { requestConversation } from '../messenger/state/conversation-request-store';
import { threadTsOf } from '../messenger/thread/thread-target';
import type { MessageItem, NextItem } from './next-item';
import { isThreadReply } from './thread-reply';

export const hasThread = ({ message }: MessageItem): boolean =>
  message.replyCount > 0 || message.threadTs !== null;

const openMessage = (item: MessageItem): void => {
  const { conversationId, ts } = item.message;
  const messageTs = isThreadReply(item.message) ? ts : null;
  requestConversation(
    hasThread(item)
      ? { conversationId, threadTs: threadTsOf(item.message), messageTs }
      : { conversationId, threadTs: null, messageTs: ts },
  );
  showConversation(conversationId);
};

export const useOpenNext = (): ((item: NextItem) => void) => {
  const openRun = useOpenRun();
  const { thread } = useMailCommands();
  return useCallback(
    (item) => {
      if (item.kind === 'message') {
        openMessage(item);
        return;
      }
      if (item.kind === 'run') {
        openRun(item.run);
        return;
      }
      openThread(item.thread.id);
      thread.markRead(item.thread);
    },
    [openRun, thread],
  );
};
