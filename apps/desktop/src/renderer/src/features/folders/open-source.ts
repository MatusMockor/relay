import {
  type ChatConnectionId,
  type ChatConversationId,
  parseChatConversationId,
} from '@relay/shared';
import { type Folder, isMailFolder } from '../../state/folders';

export const openWorkspaceOf = (folder: Folder): ChatConnectionId | null => {
  if (folder.kind === 'chatWorkspace') {
    return folder.connectionId;
  }
  return folder.kind === 'chatConversation'
    ? parseChatConversationId(folder.conversationId).connectionId
    : null;
};

export const openChatOf = (folder: Folder): ChatConversationId | null =>
  folder.kind === 'chatConversation' ? folder.conversationId : null;

export const isDiscordOpen = (folder: Folder): boolean =>
  folder.kind === 'discord' || folder.kind === 'discordHome';

export const isMailOpen = isMailFolder;
