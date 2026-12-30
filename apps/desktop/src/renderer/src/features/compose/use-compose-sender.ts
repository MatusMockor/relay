import type { AccountScope } from '@relay/client';
import type { AccountId, MailAccount } from '@relay/shared';
import { useEffect, useState } from 'react';
import type { ComposeInit } from '../../state/ui-store';
import { isSenderGone, senderProblem } from '../mail/sender';
import { useAccountsModel } from '../mail/use-accounts-model';

export interface ComposeSender {
  readonly id: AccountId | undefined;
  readonly account: MailAccount | undefined;
  readonly gone: boolean;
  readonly problem: string | null;
  readonly pick: (id: AccountId | undefined) => void;
}

export const useComposeSender = (init: ComposeInit, scope: AccountScope): ComposeSender => {
  const model = useAccountsModel();
  const first = (scope === 'all' ? model.primary?.id : scope) ?? model.accounts[0]?.id;
  const [chosen, pick] = useState(init.accountId);
  const id = chosen ?? first;
  const shown = id === undefined ? undefined : model.byId.get(id)?.id;
  useEffect(() => {
    if (chosen === undefined && shown !== undefined) {
      pick(shown);
    }
  }, [chosen, shown]);
  return {
    id,
    account: id === undefined ? undefined : model.byId.get(id),
    gone: id !== undefined && isSenderGone(model, id),
    problem: senderProblem(model, id),
    pick,
  };
};
