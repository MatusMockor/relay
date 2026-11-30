import { plural } from '@relay/client';

export const localCount = (count: number): string =>
  `${String(count)} ${plural(count, 'lokálny', 'lokálne', 'lokálnych')}`;
