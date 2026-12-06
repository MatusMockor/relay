import { useMemo } from 'react';
import { useWallClock } from '../inbox/use-wall-clock';
import { type ReminderChoice, reminderChoices } from './reminder-choices';

export const useReminderChoices = (now: () => Date): readonly ReminderChoice[] => {
  const clock = useWallClock(now);
  return useMemo(() => reminderChoices(clock), [clock]);
};
