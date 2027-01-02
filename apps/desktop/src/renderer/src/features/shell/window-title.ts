import type { Folder } from '../../state/folders';

const TITLES: Readonly<Partial<Record<Folder['kind'], string>>> = {
  next: 'Na rade',
  agents: 'Agenti',
  agentRun: 'Agenti',
  sources: 'Zdroje',
  discord: 'Discord',
  discordHome: 'Discord',
  chatWorkspace: 'Slack',
  chatConversation: 'Slack',
  unified: 'Všetky správy',
  taskSystem: 'Úlohy',
};

export interface ShownView {
  readonly folder: Folder;
  readonly openThreadId: string | null;
  readonly openConversationId: string | null;
}

const viewTitle = ({ folder, openThreadId, openConversationId }: ShownView): string => {
  if (openThreadId !== null) {
    return 'Pošta';
  }
  return openConversationId === null ? (TITLES[folder.kind] ?? 'Pošta') : 'Slack';
};

export const windowTitleOf = (view: ShownView): string => `Relay · ${viewTitle(view)}`;
