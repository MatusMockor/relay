import { capitalize, dayDiff, WEEKDAYS } from '@relay/client';

const DAY = new Intl.DateTimeFormat('sk-SK', { day: 'numeric', month: 'long' });

const NEAR_DAYS: Readonly<Record<string, string>> = { '0': 'dnes', '-1': 'včera' };

const nameOf = (date: Date, now: Date): string =>
  NEAR_DAYS[String(dayDiff(date, now))] ?? WEEKDAYS[date.getDay()] ?? '';

export const dayLabel = (iso: string, now: Date): string => {
  const date = new Date(iso);
  const year = date.getFullYear() === now.getFullYear() ? '' : ` ${String(date.getFullYear())}`;
  return `${capitalize(nameOf(date, now))}, ${DAY.format(date)}${year}`;
};
