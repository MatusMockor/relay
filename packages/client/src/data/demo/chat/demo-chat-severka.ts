import { DEMO_SELF } from './demo-chat-ids';
import type { DemoChatWorkspaceSeed } from './demo-chat-types';

const KATKA = 'U11KATKA';
const JURAJ = 'U11JURAJ';

export const DEMO_SEVERKA: DemoChatWorkspaceSeed = {
  teamId: 'T02SEVERKA',
  name: 'Štúdio Severka',
  url: 'https://studio-severka.slack.com',
  selfId: DEMO_SELF,
  showAll: false,
  members: [
    { id: DEMO_SELF, displayName: 'Ty' },
    { id: KATKA, displayName: 'Katka Malíková' },
    { id: JURAJ, displayName: 'Juraj Sokol' },
  ],
  emoji: [],
  conversations: [
    {
      externalId: 'C11WEB',
      kind: 'channel',
      name: 'novy-web',
      topic: 'Redizajn webu štúdia',
      unread: 1,
      messages: [
        {
          minutesAgo: 205,
          author: KATKA,
          text: 'Nahrala som nové fotky na úvodnú stránku.',
        },
        {
          minutesAgo: 130,
          author: JURAJ,
          text: 'Texty na podstránku Služby sú hotové, môžeme ich prepísať na web.',
        },
      ],
    },
    {
      externalId: 'G11NABOR',
      kind: 'privateChannel',
      name: 'nabor',
      hidden: true,
      messages: [
        {
          minutesAgo: 3_100,
          author: JURAJ,
          text: 'V piatok príde na pohovor nová grafička.',
        },
      ],
    },
    {
      externalId: 'D11KATKA',
      kind: 'direct',
      name: 'Katka Malíková',
      memberId: KATKA,
      messages: [
        {
          minutesAgo: 1_650,
          author: KATKA,
          text: 'Pošleš mi prosím faktúru za november?',
        },
        { minutesAgo: 1_600, author: DEMO_SELF, text: 'Jasné, pošlem ju dnes večer.' },
      ],
    },
  ],
};
