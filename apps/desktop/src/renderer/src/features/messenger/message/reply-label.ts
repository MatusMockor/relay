import { plural } from '@relay/client';

export const replyCountLabel = (count: number): string =>
  `${String(count)} ${plural(count, 'odpoveď', 'odpovede', 'odpovedí')}`;
