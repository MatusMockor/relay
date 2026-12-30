import { dayDiff, hm, messageTimeLabel } from '@relay/client';
import type { AgentOverview } from '@relay/shared';

export const dayAndTime = (iso: string, now: Date): string => {
  const date = new Date(iso);
  return messageTimeLabel(iso, now).replace(` ${hm(date)}`, ` o ${hm(date)}`);
};

export const lastReadLabel = (overview: AgentOverview, now: Date): string | null => {
  const last = overview
    .filter(({ status }) => status === 'ok')
    .map(({ checkedAt }) => checkedAt)
    .sort((left, right) => Date.parse(right) - Date.parse(left))[0];
  if (last === undefined) {
    return null;
  }
  return dayDiff(new Date(last), now) === 0
    ? `Aktualizované o ${hm(new Date(last))}`
    : `Aktualizované ${dayAndTime(last, now)}`;
};
