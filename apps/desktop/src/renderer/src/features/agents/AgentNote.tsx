import type { AgentSourceSnapshot } from '@relay/shared';
import { Button } from '@relay/ui';
import { openSourceSetup } from '../connect/source-connection';
import type { AgentOverviewClient } from './agent-overview-client';
import { hasOutdatedRuns } from './outdated-runs';
import { SOURCE_NAME } from './source-meta';
import { useSignInEndsSoon } from './use-sign-in-ends-soon';

export interface AgentNoteProps {
  readonly snapshot: AgentSourceSnapshot;
  readonly now: Date;
  readonly client: AgentOverviewClient;
}

const limitWords = ({ runs }: AgentSourceSnapshot): string =>
  `Zobrazených prvých ${String(runs.length)}, zoznam môže byť neúplný.`;

const wordsOf = (snapshot: AgentSourceSnapshot): string =>
  [
    snapshot.detail,
    snapshot.limited ? limitWords(snapshot) : null,
    hasOutdatedRuns(snapshot) ? 'Posledné známe úlohy sú označené ako staršie.' : null,
  ]
    .filter((part) => part !== null)
    .join(' ');

export function AgentNote({ snapshot, now, client }: AgentNoteProps) {
  const { source } = snapshot;
  const name = SOURCE_NAME[source];
  const endsSoon = useSignInEndsSoon(client, source, now);
  return (
    <div className="ag-trouble" role="status" aria-label={`${name}: upozornenie`}>
      <b>{name}</b>
      <span className="ag-trouble-t">{wordsOf(snapshot)}</span>
      {endsSoon ? (
        <Button
          aria-label={`Obnoviť prihlásenie ${name}`}
          onClick={() => {
            openSourceSetup(source);
          }}
        >
          Obnoviť prihlásenie
        </Button>
      ) : null}
    </div>
  );
}
