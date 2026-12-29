import { chatConversationTitle, isChatChannel } from '@relay/client';
import { useChatConnections, useChatConversations } from '@relay/client/react';
import type { StrokeIconName } from '@relay/ui';
import { useDiscordShortcuts } from '../../data/hooks/use-discord-shortcuts';
import type { Folder } from '../../state/folders';

export interface SourceTitle {
  readonly label: string;
  readonly icon: StrokeIconName;
}

export const UNIFIED_LABEL = 'Všetky správy';

export const AGENTS_LABEL = 'Agenti';

export const useSourceTitle = (folder: Folder): SourceTitle | null => {
  const connections = useChatConnections().data;
  const conversations = useChatConversations().data;
  const shortcuts = useDiscordShortcuts();
  if (folder.kind === 'unified') {
    return { label: UNIFIED_LABEL, icon: 'layers' };
  }
  if (folder.kind === 'chatWorkspace') {
    const connection = connections?.find((item) => item.id === folder.connectionId);
    return { label: connection?.workspaceName ?? 'Slack', icon: 'hash' };
  }
  if (folder.kind === 'chatConversation') {
    const conversation = conversations?.find((item) => item.id === folder.conversationId);
    if (conversation === undefined) {
      return { label: 'Konverzácia', icon: 'bubble' };
    }
    return isChatChannel(conversation)
      ? { label: conversation.name, icon: 'hash' }
      : { label: chatConversationTitle(conversation), icon: 'bubble' };
  }
  if (folder.kind === 'discord') {
    const shortcut = shortcuts.find((item) => item.id === folder.shortcutId);
    return { label: shortcut?.label ?? 'Discord', icon: 'people' };
  }
  return folder.kind === 'agents' ? { label: AGENTS_LABEL, icon: 'robot' } : null;
};
