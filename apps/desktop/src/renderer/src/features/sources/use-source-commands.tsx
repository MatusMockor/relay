import { useChatConnections, useChatEnabled, useShownChatEntries } from '@relay/client/react';
import { type AgentOverview, isSourceVisible, visibleSources } from '@relay/shared';
import { useDiscordShortcuts } from '../../data/hooks/use-discord-shortcuts';
import {
  useAgentOverviewEnabled,
  useSourceVisibility,
} from '../../data/hooks/use-source-visibility';
import { useAgentOverviewQuery, useVisibleAgentClient } from '../agents/use-agent-overview';
import { useOpenRun } from '../agents/use-open-run';
import { useSourceConnections } from '../connect/source-connection';
import { agentCommands } from '../palette/agent-commands';
import { agentWorkCommands } from '../palette/agent-work-commands';
import { conversationJumpCommands, workspaceCommands } from '../palette/chat-commands';
import type { Command } from '../palette/command';
import { discordCommands } from '../palette/discord-commands';
import {
  connectCommands,
  manageSourcesCommand,
  nextCommand,
  unifiedCommand,
} from '../palette/hub-commands';
import { useMailSourceCommands } from '../palette/use-mail-source-commands';
import { useSearchSources } from '../search/use-search-sources';

const NO_AGENTS: AgentOverview = [];

export const useSourceCommands = (): Command[] => {
  const chat = useChatEnabled();
  const connections = useChatConnections().data ?? [];
  const entries = useShownChatEntries();
  const shortcuts = useDiscordShortcuts();
  const agentOverview = useAgentOverviewEnabled();
  const overview = useAgentOverviewQuery(useVisibleAgentClient());
  const openRun = useOpenRun();
  const visibility = useSourceVisibility();
  const states = useSourceConnections();
  const ready = useSearchSources();
  const mail = useMailSourceCommands();
  const missing = visibleSources(visibility).filter((key) => states[key] === 'missing');
  return [
    nextCommand,
    ...workspaceCommands(connections),
    ...conversationJumpCommands(entries),
    ...(ready.discord ? discordCommands(shortcuts) : []),
    ...(agentOverview ? agentCommands(ready.agents) : []),
    ...(agentOverview ? agentWorkCommands(overview.data ?? NO_AGENTS, ready.agents, openRun) : []),
    ...(ready.mail ? mail : []),
    ...(chat ? [unifiedCommand(isSourceVisible(visibility, 'mail'))] : []),
    manageSourcesCommand,
    ...connectCommands(missing),
  ];
};
