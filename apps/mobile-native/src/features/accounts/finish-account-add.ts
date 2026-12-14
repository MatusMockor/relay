import { type RefObject, useEffect, useRef } from 'react';
import type { AccountId } from '@relay/shared';
import type { AddAccountOrigin, RootNavigation } from '../../navigation/routes';
import { useInboxScope } from '../inbox/use-inbox-scope';
import { useRemovalLog } from './removal-log';

export const useMountedRef = (): RefObject<boolean> => {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
};

const finishers: Record<AddAccountOrigin, (navigation: RootNavigation) => void> = {
  welcome: (navigation) => {
    navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
  },
  accounts: (navigation) => {
    navigation.popTo('Accounts');
  },
  inbox: (navigation) => {
    navigation.popTo('Main', { screen: 'Mail' });
  },
};

const KEEPS_SCOPE: ReadonlySet<AddAccountOrigin> = new Set(['welcome']);

const selectAdded = (
  origin: AddAccountOrigin,
  accountId: AccountId,
  removed: ReadonlySet<AccountId>,
): void => {
  if (KEEPS_SCOPE.has(origin) || removed.has(accountId)) {
    return;
  }
  useInboxScope.getState().selectScope(accountId);
};

export type FinishAccountAdd = (
  navigation: RootNavigation,
  accountId: AccountId,
  owns: () => boolean,
) => void;

export const useFinishAccountAdd = (origin: AddAccountOrigin = 'welcome'): FinishAccountAdd => {
  const removals = useRemovalLog();
  return (navigation, accountId, owns) => {
    selectAdded(origin, accountId, removals.removedInSession());
    if (!owns()) {
      return;
    }
    finishers[origin](navigation);
  };
};
