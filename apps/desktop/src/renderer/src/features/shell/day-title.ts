import { capitalize, WEEKDAYS } from '@relay/client';

const MONTHS_OF = [
  'januára',
  'februára',
  'marca',
  'apríla',
  'mája',
  'júna',
  'júla',
  'augusta',
  'septembra',
  'októbra',
  'novembra',
  'decembra',
];

export const dayTitle = (date: Date): string =>
  `${capitalize(WEEKDAYS[date.getDay()] ?? '')} ${String(date.getDate())}. ${MONTHS_OF[date.getMonth()] ?? ''}`;
