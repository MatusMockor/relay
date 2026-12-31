import { useEffect } from 'react';
import { useUiStore } from '../../state/ui-store';
import { windowTitleOf } from './window-title';

export const useWindowTitle = (): void => {
  const title = useUiStore(windowTitleOf);
  useEffect(() => {
    const before = document.title;
    return () => {
      document.title = before;
    };
  }, []);
  useEffect(() => {
    document.title = title;
  }, [title]);
};
