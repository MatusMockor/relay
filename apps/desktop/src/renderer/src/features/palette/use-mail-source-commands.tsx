import { useAccountsMailboxes, useLabels } from '@relay/client/react';
import type { MailAccount } from '@relay/shared';
import { FolderIcon } from '@relay/ui';
import { type Folder, INBOX } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { SourceLogo } from '../connect/SourceLogo';
import { labelEntries, mailboxEntries } from '../folders/folder-sections';
import type { FolderTreeEntry } from '../folders/folder-tree';
import { selectFolder } from '../mail/navigation';
import { useAccountsModel } from '../mail/use-accounts-model';
import { SOURCE_LABEL } from '../sources/source-names';
import type { Command } from './command';

const nameOf = ({ path, delimiter }: FolderTreeEntry<unknown>): string =>
  delimiter === null || delimiter === '' ? path : path.split(delimiter).join(' / ');

const goTo = (folder: Folder) => () => {
  selectFolder(folder);
};

export const useMailSourceCommands = (): Command[] => {
  const model = useAccountsModel();
  const scope = useUiStore((state) => state.scope);
  const labels = useLabels().data ?? [];
  const accounts = model.accounts.filter(({ id }) => scope === 'all' || id === scope);
  const mailboxes = useAccountsMailboxes(accounts.map(({ id }) => id));
  const leavesOf = (account: MailAccount, index: number): Command[] => {
    const shared = {
      sub: account.displayName,
      keys: [],
      group: 'sources' as const,
      typedOnly: true,
    };
    const folders = mailboxEntries(mailboxes[index]?.data ?? []).map((entry) => ({
      ...shared,
      id: `mailbox-${entry.value.id}`,
      label: nameOf(entry),
      icon: <FolderIcon name="folder" />,
      alias: 'priecinok posta mail',
      run: goTo({ kind: 'mailbox', mailboxId: entry.value.id, accountId: account.id }),
    }));
    const own = labels.filter(({ accountId }) => accountId === account.id);
    const tags = labelEntries(own).map((entry) => ({
      ...shared,
      id: `label-${entry.value.id}`,
      label: nameOf(entry),
      icon: <FolderIcon name="label" />,
      alias: 'stitok posta mail',
      run: goTo({ kind: 'label', labelId: entry.value.id }),
    }));
    return [...folders, ...tags];
  };
  return [
    {
      id: 'go-mail',
      label: SOURCE_LABEL.mail,
      sub: model.current?.displayName ?? 'Všetky účty',
      keys: [],
      icon: <SourceLogo source="mail" size={16} />,
      alias: 'mail dorucena posta inbox',
      group: 'sources',
      run: goTo(INBOX),
    },
    ...accounts.flatMap(leavesOf),
  ];
};
