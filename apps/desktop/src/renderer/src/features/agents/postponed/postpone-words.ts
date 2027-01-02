import { dayDiff, hm } from '@relay/client';
import { dayAndTime } from '../run-time';
import type { PostponedRun } from './postponed-runs';

export const HIDE = 'Skryť';
export const POSTPONE = 'Odložiť do zajtra';
export const RESTORE = 'Vrátiť do zoznamu';
export const POSTPONED = 'Odložené';

export const postponedWords = ({ until }: Pick<PostponedRun, 'until'>, now: Date): string => {
  if (until === null) {
    return 'Skryté, kým sa nezmení';
  }
  const end = new Date(until);
  const moment = dayDiff(end, now) === 1 ? `zajtra ${hm(end)}` : dayAndTime(until, now);
  return `${POSTPONED} do ${moment}`;
};
