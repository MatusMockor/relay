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

export const finishAccountAdd = (
  navigation: RootNavigation,
  origin: AddAccountOrigin | undefined,
  mounted: RefObject<boolean>,
): void => {
  if (!mounted.current) {
    return;
  }
  if (origin === 'accounts') {
    navigation.popTo('Accounts');
    return;
  }
  navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
};
