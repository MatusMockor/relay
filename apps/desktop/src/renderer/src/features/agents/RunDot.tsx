import type { AgentRun } from '@relay/shared';
import { cx } from '@relay/ui';
import { runStatus } from './run-words';

export function RunDot({ run }: { readonly run: Pick<AgentRun, 'state' | 'ending'> }) {
  const isNeutral = runStatus(run.state, run.ending).tone === 'off';
  return <span className={cx('ag-dot', !isNeutral && `ag-dot-${run.state}`)} aria-hidden="true" />;
}
