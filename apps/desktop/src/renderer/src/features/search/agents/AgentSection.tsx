import type { AgentRun } from '@relay/shared';
import { Icon } from '@relay/ui';
import type { ReactNode } from 'react';
import { matchCount } from '../shown-matches';
import type { RunResults } from './use-run-results';

export const AGENT_SECTION = 'Agenti';
export const AGENT_ERROR_NOTE = 'Prehľad agentov sa nepodarilo načítať, ich úlohy tu chýbajú.';

export const AGENT_NOT_LOADED_NOTE = 'Prehľad agentov ešte nie je načítaný, ich úlohy tu chýbajú.';

const NOTES: Partial<Record<RunResults['status'], string>> = {
  error: AGENT_ERROR_NOTE,
  notLoaded: AGENT_NOT_LOADED_NOTE,
};

export interface AgentSectionProps {
  readonly results: RunResults;
  readonly renderRun: (run: AgentRun) => ReactNode;
}

export function AgentSection({ results, renderRun }: AgentSectionProps) {
  const { items, status } = results;
  const pending = status === 'pending';
  const note = NOTES[status];
  if (note !== undefined) {
    return (
      <div className="spal-note" role="status">
        {note}
      </div>
    );
  }
  if (status === 'idle' || (!pending && items.length === 0)) {
    return null;
  }
  return (
    <div role="group" aria-label={AGENT_SECTION} aria-busy={pending}>
      <div className="spal-sec">
        <Icon name="robot" size={14} />
        {AGENT_SECTION}
        <span className="r">{pending ? 'načítavam…' : matchCount(results)}</span>
      </div>
      {items.map(renderRun)}
    </div>
  );
}
