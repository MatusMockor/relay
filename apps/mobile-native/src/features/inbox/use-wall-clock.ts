import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

const msUntilNextDay = (now: Date): number => {
  const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return nextDay.getTime() - now.getTime();
};

const systemNow = (): Date => new Date();

export const useWallClock = (clock: () => Date = systemNow): Date => {
  const [now, setNow] = useState(clock);
  useEffect(() => {
    const timer = setTimeout(() => {
      setNow(clock());
    }, msUntilNextDay(now));
    return () => {
      clearTimeout(timer);
    };
  }, [now, clock]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setNow(clock());
      }
    });
    return () => {
      subscription.remove();
    };
  }, [clock]);
  return now;
};
