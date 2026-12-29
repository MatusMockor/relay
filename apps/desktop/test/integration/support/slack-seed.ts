import type { SlackStub, SlackStubMessage } from '@relay/config/test-infra';

export const OWNER = 'U0OWNER';
export const JANA = 'U0JANA';
export const KATKA = 'U0KATKA';

export const GENERAL = 'C0GENERAL';
export const RANDOM = 'C0RANDOM';
export const LONG = 'C0LONG';
export const GROUP = 'G0TRIO';
export const DIRECT = 'D0KATKA';

export const ACME = 'Acme Digital';
export const SEVERKA = 'Štúdio Severka';

export const TEXTS = {
  root: 'Zákazník schválil nový košík, kedy ho nasadíme?',
  reply: 'Ideálne budúci pondelok, po testoch košíka.',
  last: 'Migráciu databázy spúšťame dnes večer.',
  cake: 'V kuchynke je tortička, kto príde skôr, ten si dá.',
  invoice: 'Pošleš mi prosím faktúru za november?',
  moved: 'Porada sa presúva na stredu.',
  greeting: 'Ahojte, zajtra som na ceste.',
  ancient: 'Starý košík vypneme na konci roka.',
} as const;

const DAY_S = 24 * 3_600;
export const LONG_COUNT = 400;

export const tsAgo = (seconds: number): string =>
  `${String(Math.floor(Date.now() / 1_000) - seconds)}.000100`;

export const said = (
  user: string,
  text: string,
  secondsAgo: number,
  extra: object = {},
): SlackStubMessage => ({ type: 'message', ts: tsAgo(secondsAgo), user, text, ...extra });

export const entryText = (number: number): string => `Zápis číslo ${String(number)}.`;

const person = (id: string, displayName: string) => ({
  id,
  name: displayName.toLowerCase(),
  real_name: displayName,
  profile: { display_name: displayName },
});

const identify = (slack: SlackStub, id: string, name: string): void => {
  Object.assign(slack.team, { id, name, url: `https://${id.toLowerCase()}.slack.test/` });
  Object.assign(slack.self, { userToken: `xoxp-${id}`, appToken: `xapp-${id}` });
  slack.self.scopes.push(
    'im:history',
    'im:write',
    'mpim:read',
    'mpim:history',
    'reactions:write',
    'search:read',
  );
  slack.sentAtSeconds = Math.floor(Date.now() / 1_000);
  slack.users.push(person(JANA, 'Jana Malá'), person(KATKA, 'Katka Malíková'));
};

const channel = (id: string, name: string, readSecondsAgo: number) => ({
  id,
  name,
  is_channel: true,
  is_member: true,
  last_read: tsAgo(readSecondsAgo),
});

export const seedAcme = (slack: SlackStub): void => {
  identify(slack, 'T0ACME', ACME);
  slack.conversations.push(
    channel(GENERAL, 'vseobecne', 4_000),
    channel(RANDOM, 'nahodne', 60),
    channel(LONG, 'zapisy', 60),
    { id: GROUP, name: 'mpdm-owner--jana--katka-1', is_mpim: true, last_read: tsAgo(60) },
  );
  const root = said(JANA, TEXTS.root, 5_000, { reply_count: 1, latest_reply: tsAgo(4_500) });
  slack.messages.set(GENERAL, [
    said(KATKA, TEXTS.ancient, 90 * DAY_S),
    root,
    said(KATKA, TEXTS.reply, 4_500, { thread_ts: root.ts, parent_user_id: JANA }),
    said(JANA, TEXTS.last, 3_000),
  ]);
  slack.messages.set(RANDOM, [said(JANA, TEXTS.cake, 7_200)]);
  slack.messages.set(GROUP, [
    said(JANA, TEXTS.moved, 90 * DAY_S),
    said(KATKA, TEXTS.greeting, 7_200),
  ]);
  slack.messages.set(
    LONG,
    Array.from({ length: LONG_COUNT }, (_item, index) =>
      said(JANA, entryText(index + 1), (LONG_COUNT - index) * (DAY_S / 4)),
    ),
  );
};

export const seedSeverka = (slack: SlackStub): void => {
  identify(slack, 'T0SEVERKA', SEVERKA);
  slack.conversations.push({
    id: DIRECT,
    is_im: true,
    is_open: true,
    user: KATKA,
    last_read: tsAgo(60),
  });
  slack.messages.set(DIRECT, [said(KATKA, TEXTS.invoice, 3_600)]);
};
