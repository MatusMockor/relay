import { Icon } from '@relay/ui';
import type { ReactNode } from 'react';
import { matchCount } from '../shown-matches';
import type { RunResults } from './use-run-results';
import type { WorkMatch } from './work-matches';

export const AGENT_SECTION = 'Agenti';
export const AGENT_ERROR_NOTE = 'Prehľad agentov sa nepodarilo načítať, ich úlohy tu chýbajú.';

export interface AgentSectionProps {
  readonly results: RunResults;
  readonly renderMatch: (match: WorkMatch) => ReactNode;
}

export function AgentSection({ results, renderMatch }: AgentSectionProps) {
  const { items, status } = results;
  const pending = status === 'pending';
  if (status === 'error') {
    return (
      <div className="spal-note" role="status">
        {AGENT_ERROR_NOTE}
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
      {items.map(renderMatch)}
    </div>
  );
}
