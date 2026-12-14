import { type RefObject, useEffect, useRef } from 'react';
import type { AddAccountOrigin, RootNavigation } from '../../navigation/routes';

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

export const finishAccountAdd = (
  navigation: RootNavigation,
  origin: AddAccountOrigin | undefined,
  owns: () => boolean,
): void => {
  if (!owns()) {
    return;
  }
  finishers[origin ?? 'welcome'](navigation);
};
