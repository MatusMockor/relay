import {
  createDemoChatClient,
  DEMO_SELF,
  type DemoChatConversationSeed,
  demoChatIds,
} from '@relay/client/demo';
import { type ChatConversationKind, isChatThreadOnly } from '@relay/shared';

const LUCIA = 'U01LUCIA';

export const ROOT_TEXT = 'Začiatok vlákna';
export const ASKED_TEXT = 'Čo na to povieš?';
export const LAST_TEXT = 'Posledná odpoveď';

export const workspaceWith = (...conversations: readonly DemoChatConversationSeed[]) => ({
  teamId: 'T01ACME',
  name: 'Acme Digital',
  url: 'https://acme-digital.slack.com',
  selfId: DEMO_SELF,
  showAll: true,
  members: [
    { id: DEMO_SELF, displayName: 'Ty' },
    { id: LUCIA, displayName: 'Lucia Hrubá' },
  ],
  emoji: [],
  conversations,
});

export const threadClient = async (kind: ChatConversationKind, isMention: boolean) => {
  const client = createDemoChatClient({
    workspaces: [
      workspaceWith({
        externalId: 'C01GENERAL',
        kind,
        name: 'vseobecne',
        messages: [
          {
            minutesAgo: 50,
            author: DEMO_SELF,
            text: ROOT_TEXT,
            replies: [
              {
                minutesAgo: 9,
                author: LUCIA,
                text: isMention ? `${ASKED_TEXT} <@${DEMO_SELF}>` : ASKED_TEXT,
              },
              { minutesAgo: 3, author: LUCIA, text: LAST_TEXT },
            ],
          },
        ],
      }),
    ],
  });
  const [item] = (await client.listAttention()).filter(({ message }) => isChatThreadOnly(message));
  const threadTs = item?.message.threadTs ?? '';
  return { client, key: `thread:${demoChatIds.general}:${threadTs}` };
};
