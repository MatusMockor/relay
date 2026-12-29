import { demoText } from './demo-chat-blocks';
import { DEMO_SELF } from './demo-chat-ids';
import type { DemoChatWorkspaceSeed } from './demo-chat-types';

const PETER = 'U01PETER';
const ZUZANA = 'U01ZUZANA';
const TOMAS = 'U01TOMAS';
const LUCIA = 'U01LUCIA';
const DEPLOY = 'U01DEPLOY';

export const DEMO_ACME: DemoChatWorkspaceSeed = {
  teamId: 'T01ACME',
  name: 'Acme Digital',
  url: 'https://acme-digital.slack.com',
  selfId: DEMO_SELF,
  showAll: true,
  members: [
    { id: DEMO_SELF, displayName: 'Ty' },
    { id: PETER, displayName: 'Peter Novák' },
    { id: ZUZANA, displayName: 'Zuzana Poláková' },
    { id: TOMAS, displayName: 'Tomáš Baláž' },
    { id: LUCIA, displayName: 'Lucia Hrubá' },
    { id: DEPLOY, displayName: 'Deploy bot', isBot: true },
  ],
  emoji: [['acme', 'https://emoji.slack-edge.com/T01ACME/acme/0123456789abcdef.png']],
  conversations: [
    {
      externalId: 'C01GENERAL',
      kind: 'channel',
      name: 'vseobecne',
      topic: 'Oznamy pre celý tím',
      unread: 2,
      mentions: 1,
      messages: [
        {
          minutesAgo: 1_510,
          author: LUCIA,
          text: 'Dobré ráno, vo štvrtok o 10:00 máme spoločné plánovanie. Pripravte si prosím odhady.',
          reactions: [
            ['+1', [PETER, ZUZANA, DEMO_SELF]],
            ['eyes', [TOMAS]],
          ],
        },
        {
          minutesAgo: 1_440,
          author: DEMO_SELF,
          text: 'Odhady k platbám doplním do stredy.',
        },
        {
          minutesAgo: 95,
          author: TOMAS,
          text: 'Zákazník schválil nový košík :tada:',
          reactions: [['tada', [LUCIA, PETER, ZUZANA]]],
          replies: [
            {
              minutesAgo: 90,
              author: PETER,
              text: 'Super! Kedy ho chcú mať na produkcii?',
            },
            {
              minutesAgo: 84,
              author: TOMAS,
              text: 'Ideálne budúci pondelok, ak stihneme testy.',
              reactions: [['+1', [PETER]]],
            },
            {
              minutesAgo: 80,
              author: DEMO_SELF,
              text: 'Testy košíka sú hotové, ostáva 3D Secure.',
            },
          ],
        },
        {
          minutesAgo: 24,
          author: LUCIA,
          text: `<@${DEMO_SELF}> vieš sa pozrieť na padajúce platby kartou? Hlásia to traja zákazníci.`,
        },
        {
          minutesAgo: 21,
          author: LUCIA,
          text: 'Podrobnosti sú v tikete ACME-142.',
        },
      ],
    },
    {
      externalId: 'C02RELEASES',
      kind: 'channel',
      name: 'nasadenia',
      topic: 'Nasadenia a výpadky',
      messages: [
        {
          minutesAgo: 300,
          author: DEPLOY,
          text: 'Verzia 4.18.0 je nasadená na staging.',
        },
        {
          minutesAgo: 190,
          author: PETER,
          text: 'Pred nasadením treba spustiť migráciu a overiť frontu.',
          blocks: [
            { type: 'paragraph', content: [demoText('Pred nasadením treba:', { bold: true })] },
            {
              type: 'list',
              ordered: true,
              indent: 0,
              items: [
                [demoText('spustiť migráciu')],
                [demoText('overiť frontu '), demoText('payments', { code: true })],
              ],
            },
            { type: 'code', text: 'pnpm db:migrate\npnpm queue:status payments' },
            {
              type: 'paragraph',
              content: [
                demoText('Postup je v '),
                {
                  type: 'link',
                  url: 'https://acme-digital.example/wiki/nasadenie',
                  text: 'internej wiki',
                },
                demoText('.'),
              ],
            },
          ],
          reactions: [['white_check_mark', [DEMO_SELF]]],
        },
      ],
    },
    {
      externalId: 'G01VEDENIE',
      kind: 'privateChannel',
      name: 'vedenie',
      messages: [
        {
          minutesAgo: 2_900,
          author: TOMAS,
          text: 'Rozpočet na prvý kvartál je schválený, detaily pošlem mailom.',
        },
      ],
    },
    {
      externalId: 'C03RANDOM',
      kind: 'channel',
      name: 'kavicka',
      muted: true,
      unread: 6,
      messages: [
        {
          minutesAgo: 52,
          author: ZUZANA,
          text: 'V kuchynke je tortička, kto príde skôr, ten si dá.',
          files: [
            {
              id: 'F01TORTA',
              name: 'torta.png',
              mimeType: 'image/png',
              sizeBytes: 70,
              isImage: true,
              externalUrl: null,
            },
          ],
          reactions: [['acme', [PETER, LUCIA]]],
        },
      ],
    },
    {
      externalId: 'D01ZUZANA',
      kind: 'direct',
      name: 'Zuzana Poláková',
      memberId: ZUZANA,
      unread: 1,
      messages: [
        {
          minutesAgo: 46,
          author: DEMO_SELF,
          text: 'Pozrel som ten návrh formulára, vyzerá dobre.',
        },
        {
          minutesAgo: 41,
          author: ZUZANA,
          text: 'Ďakujem! Ešte upravím chybové hlášky a pošlem to na kontrolu.',
          edited: true,
        },
      ],
    },
    {
      externalId: 'G02TRIO',
      kind: 'group',
      name: 'Peter Novák, Lucia Hrubá',
      messages: [
        {
          minutesAgo: 420,
          author: PETER,
          text: 'Presuňme zajtrajšiu poradu na 14:00, dopoludnia som u zákazníka.',
        },
        { minutesAgo: 415, author: LUCIA, text: 'Mne to vyhovuje.' },
      ],
    },
  ],
};
