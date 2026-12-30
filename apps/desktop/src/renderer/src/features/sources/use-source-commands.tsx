import { useChatConnections, useChatEnabled, useShownChatEntries } from '@relay/client/react';
import { isSourceVisible, visibleSources } from '@relay/shared';
import { useDiscordShortcuts } from '../../data/hooks/use-discord-shortcuts';
import {
  useAgentOverviewEnabled,
  useSourceVisibility,
} from '../../data/hooks/use-source-visibility';
import { useSourceConnections } from '../connect/source-connection';
import { agentCommands } from '../palette/agent-commands';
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

export const useSourceCommands = (): Command[] => {
  const chat = useChatEnabled();
  const connections = useChatConnections().data ?? [];
  const entries = useShownChatEntries();
  const shortcuts = useDiscordShortcuts();
  const agentOverview = useAgentOverviewEnabled();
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
    ...(ready.mail ? mail : []),
    ...(chat ? [unifiedCommand(isSourceVisible(visibility, 'mail'))] : []),
    manageSourcesCommand,
    ...connectCommands(missing),
  ];
};
