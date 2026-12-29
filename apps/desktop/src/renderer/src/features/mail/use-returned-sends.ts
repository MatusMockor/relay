import { useDrafts } from '@relay/client/react';
import { useEffect } from 'react';
import { showNotice } from '../../state/notice-store';
import { matchReturned, type ReturnedDraft, takeReturned } from './returned-sends';
import { useAccountsModel } from './use-accounts-model';
import { type OpenDraft, useOpenDraft } from './use-open-draft';

const announce = ({ send, draft }: ReturnedDraft, openDraft: OpenDraft): void => {
  const mail = `Mail „${send.subject === '' ? '(bez predmetu)' : send.subject}“`;
  if (draft === null) {
    showNotice({ message: `${mail} sa neodoslal a v Konceptoch sa nenašiel.` });
    return;
  }
  showNotice({
    message: `${mail} sa neodoslal, je v Konceptoch.`,
    action: {
      label: 'Otvoriť',
      run: () => {
        openDraft(draft);
      },
    },
  });
};

export const useReturnedSends = (): void => {
  const { accounts } = useAccountsModel();
  const drafts = useDrafts().data;
  const openDraft = useOpenDraft();
  useEffect(() => {
    if (drafts === undefined) {
      return;
    }
    const returned = takeReturned(new Set(accounts.map(({ id }) => id)));
    matchReturned(returned, drafts).forEach((item) => {
      announce(item, openDraft);
    });
  }, [accounts, drafts, openDraft]);
};
