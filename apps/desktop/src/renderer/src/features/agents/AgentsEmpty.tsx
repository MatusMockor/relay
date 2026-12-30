import type { AgentOverview, AgentSourceKind } from '@relay/shared';
import { Button } from '@relay/ui';
import { SOURCES } from '../../state/folders';
import { openSourceSetup } from '../connect/source-connection';
import { selectFolder } from '../mail/navigation';
import { AgentsLoading, AgentsNotice } from './AgentsNotice';
import { SOURCE_NAME } from './source-meta';
import { isFirstReadDone } from './use-visible-overview';

export interface AgentsEmptyProps {
  readonly source: AgentSourceKind | null;
  readonly expected: readonly AgentSourceKind[];
  readonly overview: AgentOverview;
  readonly onRetry: () => void;
}

function NotConnected({ source }: Pick<AgentsEmptyProps, 'source'>) {
  if (source === null) {
    return (
      <AgentsNotice
        title="Žiadny agent nie je pripojený"
        text="Pripoj T3 Code, Hermes alebo Paperclip a uvidíš, čo práve robia."
      >
        <Button
          variant="primary"
          onClick={() => {
            selectFolder(SOURCES);
          }}
        >
          Pripojiť
        </Button>
      </AgentsNotice>
    );
  }
  const name = SOURCE_NAME[source];
  return (
    <AgentsNotice
      title={`${name} nie je pripojený`}
      text="Po pripojení tu uvidíš, čo práve robí a čo čaká na teba."
    >
      <Button
        variant="primary"
        onClick={() => {
          openSourceSetup(source);
        }}
      >
        Pripojiť {name}
      </Button>
    </AgentsNotice>
  );
}

export function AgentsEmpty({ source, expected, overview, onRetry }: AgentsEmptyProps) {
  if (!isFirstReadDone(overview, expected)) {
    return <AgentsLoading />;
  }
  if (overview.every(({ status }) => status === 'notConfigured')) {
    return <NotConnected source={source} />;
  }
  if (overview.some(({ status }) => status === 'ok')) {
    return (
      <AgentsNotice
        title="Nič nebeží a nič na teba nečaká"
        text="Dokončené úlohy tu ostávajú dva dni, zlyhané najviac dva týždne."
      />
    );
  }
  return (
    <AgentsNotice alert title="Úlohy sa nepodarilo načítať" text="Dôvod vidíš pri zdroji vyššie.">
      <Button onClick={onRetry}>Skúsiť znova</Button>
    </AgentsNotice>
  );
}
