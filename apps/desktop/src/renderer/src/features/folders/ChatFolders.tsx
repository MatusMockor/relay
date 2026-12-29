import { type ChatConversationEntry, chatUnreadBadge, isChatUnread } from '@relay/client';
import { useChatConnections, useChatEnabled, useShownChatEntries } from '@relay/client/react';
import type { ChatConnection } from '@relay/shared';
import { Icon } from '@relay/ui';
import { chatConversationFolder, chatWorkspaceFolder } from '../../state/folders';
import { setUi } from '../../state/ui-store';
import { conversationIcon } from '../sources/conversation-icon';
import { CHAT_OUTAGE_TEXT, useChatOutage } from '../sources/use-chat-outage';
import { sidebarConversations } from './chat-folder-entries';
import { SidebarSection } from './SidebarSection';
import { SourceFolder } from './SourceFolder';

const openSlackSettings = (): void => {
  setUi({ overlay: { kind: 'settings', section: 'messenger', adding: false } });
};

function ConversationFolder({ conversation }: ChatConversationEntry) {
  return (
    <SourceFolder
      folder={chatConversationFolder(conversation.id)}
      icon={conversationIcon(conversation.kind)}
      label={conversation.name}
      title={conversation.topic ?? conversation.name}
      count={chatUnreadBadge(conversation)}
      unread={isChatUnread(conversation)}
    />
  );
}

const failureOf = ({ status, lastError }: ChatConnection): string | null =>
  status === 'error' ? (lastError ?? 'Pripojenie nefunguje') : null;

interface WorkspaceSectionProps {
  readonly connection: ChatConnection;
  readonly entries: readonly ChatConversationEntry[];
}

function WorkspaceSection({ connection, entries }: WorkspaceSectionProps) {
  const outage = useChatOutage(connection);
  return (
    <SidebarSection
      Heading="h5"
      title={connection.workspaceName}
      collapseKey={`sec:chat:${connection.id}`}
    >
      <SourceFolder
        folder={chatWorkspaceFolder(connection.id)}
        icon="layers"
        label="Všetky konverzácie"
        title={`Slack, ${connection.workspaceName}`}
        warning={outage ? CHAT_OUTAGE_TEXT : failureOf(connection)}
      />
      {sidebarConversations(entries).map((entry) => (
        <ConversationFolder key={entry.conversation.id} {...entry} />
      ))}
    </SidebarSection>
  );
}

export function ChatFolders() {
  const enabled = useChatEnabled();
  const connections = useChatConnections().data;
  const entries = useShownChatEntries();
  if (!enabled || connections === undefined) {
    return null;
  }
  if (connections.length === 0) {
    return (
      <SidebarSection Heading="h5" title="Slack" collapseKey="sec:chat">
        <button type="button" className="f src-add" onClick={openSlackSettings}>
          <Icon name="plus" size={14} />
          <span className="fl">Pripojiť Slack</span>
        </button>
      </SidebarSection>
    );
  }
  return connections.map((connection) => (
    <WorkspaceSection
      key={connection.id}
      connection={connection}
      entries={entries.filter((entry) => entry.connection.id === connection.id)}
    />
  ));
}
