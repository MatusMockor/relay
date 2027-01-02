import { agentWorkKeyOf, type ChatConversationId } from '@relay/shared';
import { useUiStore } from '../../state/ui-store';
import { AgentWorkView } from '../agent-work/AgentWorkView';
import { ListSeriesBar } from '../agent-work/series/ListSeriesBar';
import { AgentsView } from '../agents/AgentsView';
import { SourcesView } from '../connect/SourcesView';
import { DiscordHome } from '../discord-home/DiscordHome';
import { DiscordView } from '../discord-web/DiscordView';
import { useDiscordShortcut } from '../../data/hooks/use-discord-shortcuts';
import { useLauncherExtensions } from '../launcher/use-launcher-extensions';
import { ThreadList } from '../list/ThreadList';
import { ConversationView } from '../messenger/ConversationView';
import { NextView } from '../next/NextView';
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

export interface MainPanelProps {
  readonly starting?: boolean;
}

export function MainPanel({ starting = false }: MainPanelProps) {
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
  if (folder.kind === 'discordHome') {
    return <DiscordHome />;
  }
  if (folder.kind === 'sources') {
    return <SourcesView />;
  }
  if (folder.kind === 'next') {
    return starting ? <div className="a-list" aria-busy="true" /> : <NextView />;
  }
  if (folder.kind === 'agentRun') {
    return <AgentWorkView key={agentWorkKeyOf(folder.ref)} work={folder.ref} />;
  }
  return folder.kind === 'agents' ? (
    <>
      <ListSeriesBar source={folder.source} />
      <AgentsView source={folder.source} />
    </>
  ) : (
    <ThreadList />
  );
}
