import { useChatConnections, useChatConversations } from '@relay/client/react';
import type { StrokeIconName } from '@relay/ui';
import { useDiscordShortcuts } from '../../data/hooks/use-discord-shortcuts';
import type { Folder } from '../../state/folders';
import { conversationIcon } from './conversation-icon';
import { SOURCE_LABEL } from './source-names';

export interface SourceTitle {
  readonly label: string;
  readonly icon: StrokeIconName;
}

export const NEXT_LABEL = 'Na rade';

export const SOURCES_LABEL = 'Zdroje';

export const UNIFIED_LABEL = 'Všetky správy';

export const AGENTS_LABEL = 'Agenti';

export const useSourceTitle = (folder: Folder): SourceTitle | null => {
  const connections = useChatConnections().data;
  const conversations = useChatConversations().data;
  const shortcuts = useDiscordShortcuts();
  if (folder.kind === 'next') {
    return { label: NEXT_LABEL, icon: 'layers' };
  }
  if (folder.kind === 'sources') {
    return { label: SOURCES_LABEL, icon: 'gear' };
  }
  if (folder.kind === 'discordHome') {
    return { label: SOURCE_LABEL.discord, icon: 'people' };
  }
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
    return { label: conversation.name, icon: conversationIcon(conversation.kind) };
  }
  if (folder.kind === 'discord') {
    const shortcut = shortcuts.find((item) => item.id === folder.shortcutId);
    return { label: shortcut?.label ?? 'Discord', icon: 'people' };
  }
  if (folder.kind === 'agentRun') {
    return { label: SOURCE_LABEL[folder.ref.source], icon: 'robot' };
  }
  if (folder.kind !== 'agents') {
    return null;
  }
  return {
    label: folder.source === null ? AGENTS_LABEL : SOURCE_LABEL[folder.source],
    icon: 'robot',
  };
};
