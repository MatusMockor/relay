import { type ChatConversationEntry, chatUnreadBadge, isChatUnread } from '@relay/client';
import type { ChatConnection, ChatConversationId } from '@relay/shared';
import { Icon } from '@relay/ui';
import { chatConversationFolder, chatWorkspaceFolder } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { SourceLogo } from '../connect/SourceLogo';
import { selectFolder } from '../mail/navigation';
import { conversationIcon } from '../sources/conversation-icon';
import { useChatOutage } from '../sources/use-chat-outage';
import { sidebarConversations } from './chat-folder-entries';
import { CountBadge } from './CountBadge';
import { KeepOpenToggle } from './KeepOpenToggle';
import { openChatOf } from './open-source';
import { SidebarRow } from './SidebarRow';
import { useFolderOn } from './use-folder-on';
import type { SourceMenu } from './use-source-menu';
import { useWorkspaceFold } from './workspace-fold';
import { type WorkspaceState, workspaceStateOf } from './workspace-state';

interface ConversationRowProps {
  readonly entry: ChatConversationEntry;
  readonly openId: ChatConversationId | null;
}

function ConversationRow({ entry: { conversation }, openId }: ConversationRowProps) {
  const count = chatUnreadBadge(conversation);
  const unread = isChatUnread(conversation);
  return (
    <SidebarRow
      sub
      icon={<Icon name={conversationIcon(conversation.kind)} size={14} />}
      label={conversation.name}
      title={
        conversation.topic === null || conversation.topic === ''
          ? conversation.name
          : `${conversation.name} - ${conversation.topic}`
      }
      on={conversation.id === openId}
      unread={unread}
      tail={
        <>
          {unread && count === 0 ? (
            <span className="src-new" role="img" aria-label="Neprečítané" />
          ) : null}
          <CountBadge count={count} />
        </>
      }
      onOpen={() => {
        selectFolder(chatConversationFolder(conversation.id));
      }}
    />
  );
}

function ConnectionMark({ tone, label }: Pick<WorkspaceState, 'tone' | 'label'>) {
  return (
    <span className={`src-conn ${tone}`} role="img" aria-label={label}>
      {tone === 'bad' ? <Icon name="warning" size={12} /> : <i />}
    </span>
  );
}

export interface SlackWorkspaceProps {
  readonly connection: ChatConnection;
  readonly entries: readonly ChatConversationEntry[];
  readonly menu: SourceMenu;
}

export function SlackWorkspace({ connection, entries, menu }: SlackWorkspaceProps) {
  const folder = chatWorkspaceFolder(connection.id);
  const name = connection.workspaceName;
  const on = useFolderOn(folder);
  const openId = useUiStore((state) => openChatOf(state.folder));
  const fold = useWorkspaceFold(connection.id);
  const state = workspaceStateOf(connection, useChatOutage(connection));
  const unread = entries.reduce((sum, entry) => sum + chatUnreadBadge(entry.conversation), 0);
  return (
    <div className="src-ws" role="group" aria-label={name}>
      <div className="src-ws-head">
        <KeepOpenToggle kept={fold.kept} unfolded={fold.unfolded} onToggle={fold.toggleKept} />
        <SidebarRow
          icon={<SourceLogo source="slack" />}
          label={name}
          title={state.detail === null ? `${name} - ${state.label}` : `${name} - ${state.detail}`}
          on={on}
          within={fold.selected}
          unread={entries.some((entry) => isChatUnread(entry.conversation))}
          expanded={fold.unfolded}
          tail={
            <>
              <CountBadge count={unread} />
              <ConnectionMark {...state} />
            </>
          }
          onOpen={() => {
            selectFolder(folder);
          }}
          onMenu={menu('slack', [
            {
              id: 'keep-open',
              label: fold.kept ? 'Nenechávať rozbalené' : 'Nechať rozbalené',
              run: fold.toggleKept,
            },
          ])}
        />
      </div>
      {fold.unfolded
        ? sidebarConversations(entries, openId).map((entry) => (
            <ConversationRow key={entry.conversation.id} entry={entry} openId={openId} />
          ))
        : null}
    </div>
  );
}
