import { dayDiff } from '@relay/client';
import { useRef } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';

export const useToday = (): Date => {
  const { now } = useAppContext();
  const current = now?.() ?? new Date();
  const day = useRef(current);
  if (dayDiff(current, day.current) !== 0) {
    day.current = current;
  }
  return day.current;
};
