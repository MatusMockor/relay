import type { AgentRun } from '@relay/shared';
import { Button } from '@relay/ui';
import { toggleNewsOnly } from '../next-list-store';
import { newsWords } from './news-words';

export interface NewsLineProps {
  readonly runs: readonly AgentRun[];
  readonly only: boolean;
}

export function NewsLine({ runs, only }: NewsLineProps) {
  if (runs.length === 0) {
    return null;
  }
  return (
    <div className="nx-news">
      <Button variant="ghost" aria-pressed={only} onClick={toggleNewsOnly}>
        {newsWords(runs)}
      </Button>
      {only ? (
        <Button variant="ghost" onClick={toggleNewsOnly}>
          Zobraziť všetko
        </Button>
      ) : null}
    </div>
  );
}
