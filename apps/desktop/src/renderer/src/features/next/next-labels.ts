import { isChatChannel, jiraActorOf, messageTimeLabel } from '@relay/client';
import {
  type AgentRunState,
  type AgentSourceKind,
  type ChatConversation,
  displaySubject,
  type MailAccount,
  type ThreadSummary,
} from '@relay/shared';
import type { StatusTone } from '@relay/ui';
import { SOURCE_NAME } from '../agents/source-meta';
import type { MessageItem, NextFilter, NextSectionId, RunItem } from './next-item';

export const SECTION_LABEL: Readonly<Record<NextSectionId, string>> = {
  messages: 'Zmienky a priame správy',
  attention: 'Agenti vyžadujú pozornosť',
  done: 'Dokončené',
  mail: 'Dôležitá pošta',
};

export const FILTER_LABEL: Readonly<Record<NextFilter, string>> = {
  all: 'Všetko',
  todo: 'Na riešenie',
};

export interface RunStateMeta {
  readonly tone: StatusTone;
  readonly label: string;
}

export const RUN_STATE: Readonly<Record<AgentRunState, RunStateMeta>> = {
  needsMe: { tone: 'warn', label: 'Čaká' },
  failed: { tone: 'bad', label: 'Zlyhalo' },
  working: { tone: 'busy', label: 'Pracuje' },
  done: { tone: 'ok', label: 'Hotovo' },
};

export const PROJECT_LABEL: Readonly<Record<AgentSourceKind, string>> = {
  t3: 'Projekt',
  hermes: 'Profil',
  paperclip: 'Organizácia',
};

const joined = (parts: readonly (string | null)[]): string =>
  parts.filter((part) => part !== null && part !== '').join(' · ');

const conversationName = (conversation: ChatConversation): string =>
  isChatChannel(conversation) ? `# ${conversation.name}` : conversation.name;

export const conversationLabel = (conversation: ChatConversation): string =>
  conversation.kind === 'direct' ? 'Priama správa' : conversationName(conversation);

export const messagePlace = ({ entry }: MessageItem): string =>
  joined([
    entry.connection.workspaceName,
    entry.conversation.kind === 'direct' ? null : conversationName(entry.conversation),
  ]);

export const messageKind = ({ isMention, entry }: MessageItem): string => {
  if (isMention) {
    return 'Zmienka';
  }
  return entry.conversation.kind === 'group' ? 'Skupinová správa' : 'Priama správa';
};

export const runPlace = ({ run, fromDiscord }: RunItem): string =>
  joined([
    fromDiscord ? 'Discord' : null,
    SOURCE_NAME[run.source],
    run.project,
    run.state === 'failed' ? run.detail : null,
  ]);

export const senderOf = (thread: ThreadSummary): string => {
  const sender = thread.lastSender ?? thread.participants[0];
  return jiraActorOf(thread) ?? sender?.name ?? sender?.email ?? 'Neznámy';
};

export const subjectOf = ({ subject, jiraKey }: ThreadSummary): string =>
  displaySubject(subject, jiraKey).trim() || '(bez predmetu)';

export const accountLabel = (account: MailAccount | undefined): string =>
  account === undefined ? '' : account.displayName.trim() || account.email;

export const updateLabel = (iso: string, now: Date): string => {
  const label = messageTimeLabel(iso, now);
  return label.charAt(0).toLocaleUpperCase('sk') + label.slice(1).replace(/ (\d+:\d+)$/, ' o $1');
};
