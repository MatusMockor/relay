import type { SourceKey } from '@relay/shared';
import { SOURCE_NAME } from '../agents/source-meta';

export const SOURCE_LABEL: Readonly<Record<SourceKey, string>> = {
  ...SOURCE_NAME,
  slack: 'Slack',
  discord: 'Discord',
  mail: 'Pošta',
};
