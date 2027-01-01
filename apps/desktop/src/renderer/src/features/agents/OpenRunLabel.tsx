import type { AgentRun } from '@relay/shared';
import { Icon } from '@relay/ui';
import { SOURCE_NAME } from './source-meta';

export function OpenRunLabel({ run }: { readonly run: Pick<AgentRun, 'source' | 'work'> }) {
  return run.work === null ? (
    <>
      <Icon name="external" size={14} />
      {`Otvoriť v ${SOURCE_NAME[run.source]}`}
    </>
  ) : (
    'Otvoriť'
  );
}
