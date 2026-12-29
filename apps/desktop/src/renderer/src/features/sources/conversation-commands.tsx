import { chatConversationTitle, chatConversationUrl } from '@relay/client';
import { Icon } from '@relay/ui';
import type { Platform } from '../../platform/Platform';
import type { ConversationItem } from '../mail/list-items';
import type { Command } from '../palette/use-commands';
import type { ConversationCommands } from './use-conversation-commands';

export const conversationCommands = (
  item: ConversationItem | null,
  commands: ConversationCommands,
  platform: Pick<Platform, 'openExternal'>,
): Command[] => {
  if (item === null) {
    return [];
  }
  const sub = chatConversationTitle(item.conversation);
  const external: Command = {
    id: 'chat-external',
    label: 'Otvoriť v Slacku',
    sub,
    keys: [],
    icon: <Icon name="external" />,
    alias: 'slack prehliadac odkaz',
    run: () => {
      platform.openExternal(chatConversationUrl(item));
    },
  };
  if (!item.connection.canWrite) {
    return [external];
  }
  return [
    {
      id: 'chat-read',
      label: 'Označiť ako prečítané',
      sub,
      keys: ['E'],
      icon: <Icon name="check" />,
      alias: 'slack precitane hotovo',
      run: () => {
        commands.markRead(item);
      },
    },
    external,
  ];
};
