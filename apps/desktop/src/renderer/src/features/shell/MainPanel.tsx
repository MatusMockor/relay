import type { ChatConversationId } from '@relay/shared';
import { useUiStore } from '../../state/ui-store';
import { AgentsView } from '../agents/AgentsView';
import { DiscordView } from '../discord-web/DiscordView';
import { useDiscordShortcut } from '../../data/hooks/use-discord-shortcuts';
import { useLauncherExtensions } from '../launcher/use-launcher-extensions';
import { ThreadList } from '../list/ThreadList';
import { ConversationView } from '../messenger/ConversationView';
import { TaskSystemList } from '../task-systems/TaskSystemList';
import { ThreadView } from '../thread/ThreadView';

function DiscordPanel({ shortcutId }: { readonly shortcutId: string }) {
  const shortcut = useDiscordShortcut(shortcutId);
  return shortcut === null ? null : <DiscordView shortcut={shortcut} />;
}

function ConversationPanel({ conversationId }: { readonly conversationId: ChatConversationId }) {
  return (
    <ConversationView conversationId={conversationId} messageExtensions={useLauncherExtensions()} />
  );
}

export function MainPanel() {
  const folder = useUiStore((state) => state.folder);
  const openThreadId = useUiStore((state) => state.openThreadId);
  const openConversationId = useUiStore((state) => state.openConversationId);
  if (openThreadId !== null) {
    return <ThreadView />;
  }
  if (openConversationId !== null) {
    return <ConversationPanel key={openConversationId} conversationId={openConversationId} />;
  }
  if (folder.kind === 'chatConversation') {
    return <ConversationPanel key={folder.conversationId} conversationId={folder.conversationId} />;
  }
  if (folder.kind === 'taskSystem') {
    return <TaskSystemList connectionId={folder.connectionId} />;
  }
  if (folder.kind === 'discord') {
    return <DiscordPanel shortcutId={folder.shortcutId} />;
  }
  return folder.kind === 'agents' ? <AgentsView /> : <ThreadList />;
}
