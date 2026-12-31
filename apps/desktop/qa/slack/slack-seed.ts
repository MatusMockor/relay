import type { SlackStub, SlackStubMessage } from '@relay/config/test-infra';
import { MAREK, OWNER, PETRA } from './slack-people';

export const ACME = 'Acme Vývoj';
export const BETA = 'Beta Štúdio';

export const ACME_CHANNEL = 'vyvoj';
export const ACME_PRIVATE = 'vedenie';
export const ACME_ARCHIVE = 'porady';
export const BETA_CHANNEL = 'dizajn';
export const DIRECT_PARTNER = 'Petra Nováková';

export const WORKSPACE_OF = {
  [ACME_CHANNEL]: ACME,
  [ACME_PRIVATE]: ACME,
  [ACME_ARCHIVE]: ACME,
  [DIRECT_PARTNER]: ACME,
  [BETA_CHANNEL]: BETA,
} as const;

export const CHANNEL_ID = 'C0VYVOJ';
export const PRIVATE_ID = 'G0VEDENIE';
export const DIRECT_ID = 'D0PETRA';
export const ARCHIVE_ID = 'C0PORADY';
export const BETA_CHANNEL_ID = 'C0DIZAJN';

export const TEXTS = {
  root: 'Export faktúr padá pri prázdnom zozname, vie sa na to niekto pozrieť?',
  firstReply: 'Pozriem sa na to hneď po stretnutí.',
  lastReply: 'Chýba tam kontrola prázdneho poľa.',
  own: 'Ďakujem, dám vedieť zákazníkovi.',
  rich: 'Nasadenie beží podľa plánu, kontrolný zoznam je v dokumentácii.',
  direct: 'Ahoj, máš chvíľu na krátky hovor o novom návrhu?',
  directLater: 'Stačí mi desať minút, ideálne pred obedom.',
  leadership: 'Rozpočet na prvý kvartál je schválený.',
  archived: 'Dohodli sme sa, že záloha databázy pobeží každú noc.',
  design: 'Nové ikony sú pripravené na kontrolu.',
} as const;

const secondsAgo = (seconds: number): string =>
  `${String(Math.floor(Date.now() / 1_000) - seconds)}.000100`;

const said = (user: string, text: string, ago: number, extra = {}): SlackStubMessage => ({
  type: 'message',
  ts: secondsAgo(ago),
  user,
  text,
  ...extra,
});

const channelMessages = (): SlackStubMessage[] => {
  const root = said(PETRA, TEXTS.root, 5_400, {
    reply_count: 2,
    latest_reply: secondsAgo(4_800),
    reactions: [{ name: 'eyes', count: 1, users: [MAREK] }],
  });
  const inThread = { thread_ts: root.ts, parent_user_id: PETRA };
  return [
    said(MAREK, 'Dobré ráno, dnes nasadzujeme novú verziu.', 90_000),
    root,
    said(MAREK, TEXTS.firstReply, 5_100, inThread),
    said(PETRA, TEXTS.lastReply, 4_800, inThread),
    said(MAREK, TEXTS.rich, 3_600),
    said(OWNER, TEXTS.own, 3_000),
  ];
};

const MEETING_SPACING = 8 * 3_600;
export const MEETINGS = 300;
const ARCHIVED_MEETING = 75;

const meetingMessages = (): SlackStubMessage[] =>
  Array.from({ length: MEETINGS }, (_item, index) => {
    const number = index + 1;
    const text = number === ARCHIVED_MEETING ? TEXTS.archived : `Porada číslo ${String(number)}.`;
    return said(number % 2 === 0 ? PETRA : MAREK, text, (MEETINGS - index + 5) * MEETING_SPACING);
  });

const grantScopes = (stub: SlackStub): void => {
  stub.self.scopes.push('im:history', 'im:write', 'reactions:write', 'files:read');
  stub.sentAtSeconds = Math.floor(Date.now() / 1_000);
};

export const seedAcme = (stub: SlackStub): void => {
  Object.assign(stub.team, { id: 'T0ACME', name: ACME, url: 'https://acme.slack.test/' });
  Object.assign(stub.self, { userToken: 'xoxp-qa-acme-owner', appToken: 'xapp-qa-acme-owner' });
  grantScopes(stub);
  stub.conversations.push(
    {
      id: CHANNEL_ID,
      name: ACME_CHANNEL,
      is_channel: true,
      is_member: true,
      topic: { value: 'Vývoj aplikácie, nasadenia a chyby' },
      last_read: secondsAgo(4_000),
    },
    {
      id: PRIVATE_ID,
      name: ACME_PRIVATE,
      is_group: true,
      is_private: true,
      is_member: true,
      last_read: secondsAgo(60),
    },
    {
      id: ARCHIVE_ID,
      name: ACME_ARCHIVE,
      is_channel: true,
      is_member: true,
      last_read: secondsAgo(60),
    },
    { id: DIRECT_ID, is_im: true, is_open: true, user: PETRA, last_read: secondsAgo(9_000) },
  );
  stub.messages.set(CHANNEL_ID, channelMessages());
  stub.messages.set(ARCHIVE_ID, meetingMessages());
  stub.messages.set(PRIVATE_ID, [said(MAREK, TEXTS.leadership, 7_200)]);
  stub.messages.set(DIRECT_ID, [
    said(PETRA, TEXTS.direct, 1_800),
    said(PETRA, TEXTS.directLater, 1_700),
  ]);
};

export const seedBeta = (stub: SlackStub): void => {
  Object.assign(stub.team, { id: 'T0BETA', name: BETA, url: 'https://beta.slack.test/' });
  Object.assign(stub.self, { userToken: 'xoxp-qa-beta-owner', appToken: 'xapp-qa-beta-owner' });
  grantScopes(stub);
  stub.conversations.push({
    id: BETA_CHANNEL_ID,
    name: BETA_CHANNEL,
    is_channel: true,
    is_member: true,
    last_read: secondsAgo(60),
  });
  stub.messages.set(BETA_CHANNEL_ID, [said(MAREK, TEXTS.design, 2_400)]);
};
