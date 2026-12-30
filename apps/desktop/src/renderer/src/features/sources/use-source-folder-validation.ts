import { useChatConnections, useChatConversations } from '@relay/client/react';
import { isSourceVisible } from '@relay/shared';
import { useEffect } from 'react';
import { useDeviceSettings } from '../../data/hooks/use-device-settings';
import { useServices } from '../../data/hooks/services-context';
import { NEXT } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { appHistory } from '../history/app-history';
import { backToList, selectFolder } from '../mail/navigation';
import { isSourceFolderGone, type KnownSources } from './known-sources';

const useKnownSources = (): KnownSources | null => {
  const { chat } = useServices();
  const { data } = useDeviceSettings();
  const connections = useChatConnections().data;
  const conversations = useChatConversations().data;
  if (data === undefined) {
    return null;
  }
  return {
    hiddenSources: data.hiddenSources,
    chat: isSourceVisible(data, 'slack') && chat !== undefined,
    connections,
    conversations,
    shortcuts: data.discord.shortcuts,
  };
};

export const useSourceFolderValidation = (): void => {
  const folder = useUiStore((state) => state.folder);
  const conversationId = useUiStore((state) => state.openConversationId);
  const idleThread = useUiStore((state) => state.openThreadId !== null && state.reply === null);
  const known = useKnownSources();
  const folderGone = known !== null && isSourceFolderGone(folder, known);
  const conversationGone =
    known !== null &&
    conversationId !== null &&
    isSourceFolderGone({ kind: 'chatConversation', conversationId }, known);
  const mailHidden = known !== null && !isSourceVisible(known, 'mail');
  const threadGone = mailHidden && idleThread;
  useEffect(() => {
    if (folderGone) {
      appHistory.quietly(() => {
        selectFolder(NEXT);
      });
      return;
    }
    if (conversationGone || threadGone) {
      appHistory.quietly(backToList);
    }
  }, [folderGone, conversationGone, threadGone]);
  useEffect(() => {
    if (mailHidden && useUiStore.getState().openThreadId !== null) {
      appHistory.quietly(backToList);
    }
  }, [mailHidden]);
};
