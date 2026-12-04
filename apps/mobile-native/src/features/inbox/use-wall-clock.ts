import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

const msUntilNextDay = (now: Date): number => {
  const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return nextDay.getTime() - now.getTime();
};

export const useWallClock = (): Date => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setTimeout(() => {
      setNow(new Date());
    }, msUntilNextDay(now));
    return () => {
      clearTimeout(timer);
    };
  }, [now]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setNow(new Date());
      }
    });
    return () => {
      subscription.remove();
    };
  }, []);
  return now;
};
