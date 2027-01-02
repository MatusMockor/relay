import {
  type ChatConnection,
  type ChatConversation,
  type DiscordShortcut,
  isAgentOverviewEnabled,
  isSourceVisible,
  type SourceVisibility,
} from '@relay/shared';
import { type Folder, isMailFolder } from '../../state/folders';

export interface KnownSources extends SourceVisibility {
  readonly chat: boolean;
  readonly connections: readonly ChatConnection[] | undefined;
  readonly conversations: readonly ChatConversation[] | undefined;
  readonly shortcuts: readonly DiscordShortcut[];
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
    return !isSourceVisible(known, 'discord') || isMissing(known.shortcuts, folder.shortcutId);
  }
  if (folder.kind === 'discordHome') {
    return !isSourceVisible(known, 'discord');
  }
  if (folder.kind === 'agents') {
    return folder.source === null
      ? !isAgentOverviewEnabled(known)
      : !isSourceVisible(known, folder.source);
  }
  if (folder.kind === 'agentRun') {
    return !isSourceVisible(known, folder.ref.source);
  }
  return isMailFolder(folder) && !isSourceVisible(known, 'mail');
};
