export type SearchSection = 'chat' | 'agents' | 'discord' | 'mail' | 'olderChat' | 'olderMail';

const SOURCES_FIRST: readonly SearchSection[] = [
  'chat',
  'agents',
  'discord',
  'mail',
  'olderChat',
  'olderMail',
];

const MAIL_FIRST: readonly SearchSection[] = [
  'mail',
  'chat',
  'agents',
  'discord',
  'olderMail',
  'olderChat',
];

export const sectionOrder = (fromMail: boolean): readonly SearchSection[] =>
  fromMail ? MAIL_FIRST : SOURCES_FIRST;
