import { type ChatConversationEntry, chatConversationTitle } from '@relay/client';
import type { ChatConnection } from '@relay/shared';
import { Icon } from '@relay/ui';
import { chatConversationFolder, chatWorkspaceFolder } from '../../state/folders';
import { SourceLogo } from '../connect/SourceLogo';
import { selectFolder } from '../mail/navigation';
import { conversationIcon } from '../sources/conversation-icon';
import type { Command } from './command';

export const workspaceCommands = (connections: readonly ChatConnection[]): Command[] =>
  connections.map(({ id, workspaceName }) => ({
    id: `workspace-${id}`,
    label: workspaceName,
    sub: 'Slack',
    keys: [],
    icon: <SourceLogo source="slack" size={16} />,
    alias: 'slack workspace pracovny priestor',
    group: 'sources',
    run: () => {
      selectFolder(chatWorkspaceFolder(id));
    },
  }));

export const conversationJumpCommands = (entries: readonly ChatConversationEntry[]): Command[] =>
  entries.map(({ connection, conversation }) => ({
    id: `chat-${conversation.id}`,
    label: chatConversationTitle(conversation),
    sub: connection.workspaceName,
    keys: [],
    icon: <Icon name={conversationIcon(conversation.kind)} />,
    alias: `${connection.workspaceName} slack kanal sprava konverzacia`,
    group: 'sources',
    typedOnly: true,
    run: () => {
      selectFolder(chatConversationFolder(conversation.id));
    },
  }));
