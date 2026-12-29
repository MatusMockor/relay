import type { ChatConnection, ChatConversation, DiscordShortcut } from '@relay/shared';
import type { Folder } from '../../state/folders';

export interface KnownSources {
  readonly chat: boolean;
  readonly connections: readonly ChatConnection[] | undefined;
  readonly conversations: readonly ChatConversation[] | undefined;
  readonly shortcuts: readonly DiscordShortcut[];
  readonly agents: boolean;
}

const isMissing = (items: readonly { readonly id: string }[] | undefined, id: string): boolean =>
  items !== undefined && !items.some((item) => item.id === id);

export const isSourceFolderGone = (folder: Folder, known: KnownSources): boolean => {
  if (folder.kind === 'unified') {
    return !known.chat;
  }
  if (folder.kind === 'chatWorkspace') {
    return !known.chat || isMissing(known.connections, folder.connectionId);
  }
  if (folder.kind === 'chatConversation') {
    return !known.chat || isMissing(known.conversations, folder.conversationId);
  }
  if (folder.kind === 'discord') {
    return isMissing(known.shortcuts, folder.shortcutId);
  }
  return folder.kind === 'agents' && !known.agents;
};
