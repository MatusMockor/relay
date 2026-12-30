import { useEffect, useState } from 'react';
import { useAppContext } from '../../data/hooks/services-context';

const MINUTE_MS = 60_000;

export const useMinute = (): Date => {
  const { now } = useAppContext();
  const [current, setCurrent] = useState(() => now?.() ?? new Date());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrent(now?.() ?? new Date());
    }, MINUTE_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [now]);
  return current;
};
