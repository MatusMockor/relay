import type { AccountScope, ThreadListParams } from '@relay/client';
import {
  type AccountId,
  type AgentSourceKind,
  agentWorkKeyOf,
  type AgentWorkRef,
  type ChatConnectionId,
  type ChatConversationId,
  type FolderView,
  type LabelId,
  type MailboxId,
  type SplitId,
  type TaskSystemConnectionId,
} from '@relay/shared';

export type SecondaryView = Exclude<FolderView, 'inbox' | 'mailbox' | 'label'>;
export type NavView = 'inbox' | SecondaryView;

export type Folder =
  | { readonly kind: 'next' }
  | { readonly kind: 'sources' }
  | { readonly kind: 'inbox'; readonly splitId: SplitId | null }
  | { readonly kind: 'view'; readonly view: SecondaryView }
  | { readonly kind: 'label'; readonly labelId: LabelId }
  | { readonly kind: 'mailbox'; readonly mailboxId: MailboxId; readonly accountId: AccountId }
  | { readonly kind: 'taskSystem'; readonly connectionId: TaskSystemConnectionId }
  | { readonly kind: 'unified' }
  | { readonly kind: 'chatWorkspace'; readonly connectionId: ChatConnectionId }
  | { readonly kind: 'chatConversation'; readonly conversationId: ChatConversationId }
  | { readonly kind: 'discord'; readonly shortcutId: string }
  | { readonly kind: 'discordHome' }
  | { readonly kind: 'agents'; readonly source: AgentSourceKind | null }
  | { readonly kind: 'agentRun'; readonly ref: AgentWorkRef };

const MAIL_KINDS = ['inbox', 'view', 'label', 'mailbox'] as const;

export type MailFolder = Extract<Folder, { readonly kind: (typeof MAIL_KINDS)[number] }>;

export const INBOX: MailFolder = { kind: 'inbox', splitId: null };

export const UNIFIED: Folder = { kind: 'unified' };

export const NEXT: Folder = { kind: 'next' };

export const SOURCES: Folder = { kind: 'sources' };

export const DISCORD_HOME: Folder = { kind: 'discordHome' };

export const agentsFolder = (source: AgentSourceKind | null): Folder => ({
  kind: 'agents',
  source,
});

export const AGENTS: Folder = agentsFolder(null);

export const agentRunFolder = (ref: AgentWorkRef): Folder => ({ kind: 'agentRun', ref });

export const openAgentWorkOf = (folder: Folder): AgentWorkRef | null =>
  folder.kind === 'agentRun' ? folder.ref : null;

export const sidebarFolderOf = (folder: Folder): Folder =>
  folder.kind === 'agentRun' ? agentsFolder(folder.ref.source) : folder;

export const isMailFolder = (folder: Folder): folder is MailFolder =>
  MAIL_KINDS.some((kind) => kind === folder.kind);

export const mailFolderOf = (folder: Folder): MailFolder => (isMailFolder(folder) ? folder : INBOX);

export const taskSystemFolder = (connectionId: TaskSystemConnectionId): Folder => ({
  kind: 'taskSystem',
  connectionId,
});

export const chatWorkspaceFolder = (connectionId: ChatConnectionId): Folder => ({
  kind: 'chatWorkspace',
  connectionId,
});

export const chatConversationFolder = (conversationId: ChatConversationId): Folder => ({
  kind: 'chatConversation',
  conversationId,
});

export const discordFolder = (shortcutId: string): Folder => ({ kind: 'discord', shortcutId });

export const folderKey = (folder: Folder): string => {
  if (folder.kind === 'inbox') {
    return `inbox:${folder.splitId ?? 'main'}`;
  }
  if (folder.kind === 'mailbox') {
    return `mailbox:${folder.mailboxId}`;
  }
  if (folder.kind === 'taskSystem') {
    return `taskSystem:${folder.connectionId}`;
  }
  if (folder.kind === 'chatWorkspace') {
    return `chatWorkspace:${folder.connectionId}`;
  }
  if (folder.kind === 'chatConversation') {
    return `chatConversation:${folder.conversationId}`;
  }
  if (folder.kind === 'discord') {
    return `discord:${folder.shortcutId}`;
  }
  if (folder.kind === 'agents') {
    return folder.source === null ? 'agents' : `agents:${folder.source}`;
  }
  if (folder.kind === 'agentRun') {
    return `agentRun:${agentWorkKeyOf(folder.ref)}`;
  }
  if (folder.kind === 'view') {
    return `view:${folder.view}`;
  }
  return folder.kind === 'label' ? `label:${folder.labelId}` : folder.kind;
};

export const sameFolder = (a: Folder, b: Folder): boolean => folderKey(a) === folderKey(b);

export const viewOf = (folder: Folder): FolderView => {
  const mail = mailFolderOf(folder);
  if (mail.kind === 'view') {
    return mail.view;
  }
  return mail.kind === 'inbox' ? 'inbox' : mail.kind;
};

export const usesThreadList = (folder: Folder): boolean => {
  if (!isMailFolder(folder)) {
    return folder.kind === 'unified';
  }
  return folder.kind !== 'view' || (folder.view !== 'drafts' && folder.view !== 'scheduled');
};

export const isAccountFolder = (folder: Folder): boolean =>
  folder.kind === 'label' || folder.kind === 'mailbox';

export const listParamsOf = (target: Folder, scope: AccountScope, q: string): ThreadListParams => {
  const folder = mailFolderOf(target);
  const base = {
    view: viewOf(folder),
    accountId: scope === 'all' ? undefined : scope,
    q: q.trim() === '' ? undefined : q.trim(),
  };
  if (target.kind === 'unified') {
    return { ...base, allSplits: true };
  }
  if (folder.kind === 'inbox') {
    return { ...base, splitId: folder.splitId ?? undefined };
  }
  if (folder.kind === 'mailbox') {
    return { ...base, mailboxId: folder.mailboxId };
  }
  return folder.kind === 'label' ? { ...base, labelId: folder.labelId } : base;
};

export interface ViewMeta {
  readonly label: string;
  readonly icon:
    | 'inbox'
    | 'task'
    | 'clock'
    | 'check'
    | 'send'
    | 'file'
    | 'calendar'
    | 'spam'
    | 'trash'
    | 'folder'
    | 'label';
  readonly g: string;
  readonly sub?: string;
}

export const VIEW_META: Readonly<Record<FolderView, ViewMeta>> = {
  inbox: { label: 'Doručená pošta', icon: 'inbox', g: 'I' },
  tasks: {
    label: 'Moje úlohy',
    icon: 'task',
    g: 'U',
    sub: 'Úlohy z mailov, z AI a ručne vytvorené, zoradené podľa priority',
  },
  reminders: { label: 'Pripomenuté', icon: 'clock', g: 'H' },
  done: { label: 'Hotovo', icon: 'check', g: 'E' },
  archive: { label: 'Archív', icon: 'file', g: 'A' },
  sent: { label: 'Odoslané', icon: 'send', g: 'T' },
  drafts: { label: 'Koncepty', icon: 'file', g: 'D' },
  scheduled: { label: 'Naplánované', icon: 'calendar', g: 'N' },
  spam: { label: 'Spam', icon: 'spam', g: 'P' },
  trash: { label: 'Kôš', icon: 'trash', g: 'K' },
  mailbox: { label: 'Priečinok', icon: 'folder', g: '' },
  label: { label: 'Štítok', icon: 'label', g: '' },
};

export const NAV_VIEWS: readonly NavView[] = [
  'inbox',
  'tasks',
  'reminders',
  'done',
  'archive',
  'sent',
  'drafts',
  'scheduled',
  'spam',
  'trash',
];
