import { type RefObject, useEffect, useRef } from 'react';
import type { AccountId } from '@relay/shared';
import type { AddAccountOrigin, RootNavigation } from '../../navigation/routes';
import { useInboxScope } from '../inbox/use-inbox-scope';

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

export interface AddedAccount {
  readonly origin: AddAccountOrigin | undefined;
  readonly accountId: AccountId;
}

export const finishAccountAdd = (
  navigation: RootNavigation,
  { origin = 'welcome', accountId }: AddedAccount,
  owns: () => boolean,
): void => {
  if (!owns()) {
    return;
  }
  if (!KEEPS_SCOPE.has(origin)) {
    useInboxScope.getState().selectScope(accountId);
  }
  finishers[origin](navigation);
};
