export type SearchSection =
  | 'chat'
  | 'agents'
  | 'discord'
  | 'mail'
  | 'olderChat'
  | 'olderMail'
  | 'olderAgents';

const SOURCES_FIRST: readonly SearchSection[] = [
  'chat',
  'agents',
  'discord',
  'mail',
  'olderChat',
  'olderMail',
  'olderAgents',
];

const MAIL_FIRST: readonly SearchSection[] = [
  'mail',
  'chat',
  'agents',
  'discord',
  'olderMail',
  'olderChat',
  'olderAgents',
];

export const sectionOrder = (fromMail: boolean): readonly SearchSection[] =>
  fromMail ? MAIL_FIRST : SOURCES_FIRST;
