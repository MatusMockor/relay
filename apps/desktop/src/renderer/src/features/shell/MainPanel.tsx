import { useUiStore } from '../../state/ui-store';
import { AgentsView } from '../agents/AgentsView';
import { DiscordView } from '../discord-web/DiscordView';
import { useDiscordShortcut } from '../../data/hooks/use-discord-shortcuts';
import { ThreadList } from '../list/ThreadList';
import { ConversationView } from '../messenger/ConversationView';
import { TaskSystemList } from '../task-systems/TaskSystemList';
import { ThreadView } from '../thread/ThreadView';

function DiscordPanel({ shortcutId }: { readonly shortcutId: string }) {
  const shortcut = useDiscordShortcut(shortcutId);
  return shortcut === null ? null : <DiscordView shortcut={shortcut} />;
}

export function MainPanel() {
  const folder = useUiStore((state) => state.folder);
  const openThreadId = useUiStore((state) => state.openThreadId);
  const openConversationId = useUiStore((state) => state.openConversationId);
  if (openThreadId !== null) {
    return <ThreadView />;
  }
  if (openConversationId !== null) {
    return <ConversationView key={openConversationId} conversationId={openConversationId} />;
  }
  if (folder.kind === 'chatConversation') {
    return <ConversationView key={folder.conversationId} conversationId={folder.conversationId} />;
  }
  if (folder.kind === 'taskSystem') {
    return <TaskSystemList connectionId={folder.connectionId} />;
  }
  if (folder.kind === 'discord') {
    return <DiscordPanel shortcutId={folder.shortcutId} />;
  }
  return folder.kind === 'agents' ? <AgentsView /> : <ThreadList />;
}
