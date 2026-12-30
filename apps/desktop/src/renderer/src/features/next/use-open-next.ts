import { useCallback } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { useMailCommands } from '../mail/MailActionsProvider';
import { openThread } from '../mail/navigation';
import { showConversation } from '../mail/show-conversation';
import { requestConversation } from '../messenger/state/conversation-request-store';
import { threadTsOf } from '../messenger/thread/thread-target';
import type { MessageItem, NextItem, RunItem } from './next-item';
import { rememberOpenedRun } from './seen-runs-store';

export const hasThread = ({ message }: MessageItem): boolean =>
  message.replyCount > 0 || message.threadTs !== null;

const openMessage = (item: MessageItem): void => {
  const { conversationId, ts } = item.message;
  requestConversation(
    hasThread(item)
      ? { conversationId, threadTs: threadTsOf(item.message), messageTs: null }
      : { conversationId, threadTs: null, messageTs: ts },
  );
  showConversation(conversationId);
};

export const useOpenNext = (): ((item: NextItem) => void) => {
  const { platform, now } = useAppContext();
  const { thread } = useMailCommands();
  return useCallback(
    (item) => {
      const openRun = ({ run }: RunItem): void => {
        if (run.url === null) {
          return;
        }
        platform.openExternal(run.url);
        rememberOpenedRun(run, now?.() ?? new Date());
      };
      if (item.kind === 'message') {
        openMessage(item);
        return;
      }
      if (item.kind === 'run') {
        openRun(item);
        return;
      }
      openThread(item.thread.id);
      thread.markRead(item.thread);
    },
    [now, platform, thread],
  );
};
