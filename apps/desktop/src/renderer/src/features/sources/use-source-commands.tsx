import { chatConversationTitle } from '@relay/client';
import { useChatEnabled, useShownChatEntries } from '@relay/client/react';
import { Icon } from '@relay/ui';
import { useDiscordShortcuts } from '../../data/hooks/use-discord-shortcuts';
import { useAgentOverviewEnabled } from '../../data/hooks/use-source-visibility';
import {
  AGENTS,
  chatConversationFolder,
  type Folder,
  NEXT,
  SOURCES,
  UNIFIED,
} from '../../state/folders';
import { openDiscordShortcut } from '../discord-web/discord-pick';
import { selectFolder } from '../mail/navigation';
import type { Command } from '../palette/use-commands';
import { UNIFIED_G } from '../shell/split-keys';
import { conversationIcon } from './conversation-icon';
import { AGENTS_LABEL, NEXT_LABEL, SOURCES_LABEL, UNIFIED_LABEL } from './use-source-title';

const goTo = (folder: Folder) => () => {
  selectFolder(folder);
};

const HUB_COMMANDS: readonly Command[] = [
  {
    id: 'go-next',
    label: NEXT_LABEL,
    keys: [],
    icon: <Icon name="layers" />,
    alias: 'na rade domov start prehlad',
    run: goTo(NEXT),
  },
  {
    id: 'go-sources',
    label: SOURCES_LABEL,
    keys: [],
    icon: <Icon name="gear" />,
    alias: 'zdroje pripojit spravovat skryt',
    run: goTo(SOURCES),
  },
];

export const useSourceCommands = (): Command[] => {
  const chat = useChatEnabled();
  const entries = useShownChatEntries();
  const shortcuts = useDiscordShortcuts();
  const agentOverview = useAgentOverviewEnabled();
  const unified: Command[] = chat
    ? [
        {
          id: 'go-unified',
          label: UNIFIED_LABEL,
          keys: ['G', UNIFIED_G],
          icon: <Icon name="layers" />,
          alias: 'slack maily spolu zlucene unified',
          run: goTo(UNIFIED),
        },
      ]
    : [];
  const agents: Command[] = agentOverview
    ? [
        {
          id: 'go-agents',
          label: AGENTS_LABEL,
          keys: [],
          icon: <Icon name="robot" />,
          alias: 'agent prehlad agentov ai',
          run: goTo(AGENTS),
        },
      ]
    : [];
  return [
    ...HUB_COMMANDS,
    ...unified,
    ...entries.map(({ connection, conversation }) => ({
      id: `chat-${conversation.id}`,
      label: chatConversationTitle(conversation),
      sub: connection.workspaceName,
      keys: [],
      icon: <Icon name={conversationIcon(conversation.kind)} />,
      alias: 'slack kanal sprava konverzacia',
      run: goTo(chatConversationFolder(conversation.id)),
    })),
    ...shortcuts.map((shortcut) => ({
      id: `discord-${shortcut.id}`,
      label: shortcut.label,
      sub: 'Discord',
      keys: [],
      icon: <Icon name="people" />,
      alias: 'discord server kanal',
      run: () => {
        openDiscordShortcut(shortcut.id);
      },
    })),
    ...agents,
  ];
};
