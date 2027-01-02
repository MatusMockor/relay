import { useEffect, useState } from 'react';
import { END_THRESHOLD, type FeedView, PADDING_END } from './use-feed-virtualizer';

const LASTING_MS = 120;

export const useIsNewest = (virtualizer: FeedView['virtualizer']): boolean => {
  const isShown = virtualizer.isAtEnd(PADDING_END);
  const isClose = !isShown && virtualizer.isAtEnd(END_THRESHOLD);
  const [lasts, setLasts] = useState(false);
  useEffect(() => {
    if (!isClose) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setLasts(true);
    }, LASTING_MS);
    return () => {
      window.clearTimeout(timer);
      setLasts(false);
    };
  }, [isClose]);
  return isShown || (isClose && !lasts);
};
