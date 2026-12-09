import { plural } from '../lib/text';

export const messageCountLabel = (count: number): string =>
  `${String(count)} ${plural(count, 'mail', 'maily', 'mailov')}`;
