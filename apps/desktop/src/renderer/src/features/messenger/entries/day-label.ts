import { capitalize, dayDiff, dm, WEEKDAYS } from '@relay/client';

const fullDate = (date: Date, now: Date): string => {
  const weekday = WEEKDAYS[date.getDay()] ?? '';
  if (date.getFullYear() === now.getFullYear()) {
    return `${weekday} ${dm(date)}`;
  }
  return `${weekday} ${dm(date)} ${String(date.getFullYear())}`;
};

export const dayLabel = (iso: string, now: Date): string => {
  const date = new Date(iso);
  const diff = dayDiff(date, now);
  if (diff === 0) {
    return 'Dnes';
  }
  if (diff === -1) {
    return 'Včera';
  }
  return capitalize(fullDate(date, now));
};
