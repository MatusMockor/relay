import type { AgentSourceKind } from '@relay/shared';
import { Button, Icon } from '@relay/ui';
import type { ReactNode } from 'react';
import { SOURCES } from '../../state/folders';
import { selectFolder } from '../mail/navigation';
import { SOURCE_NAME } from './source-meta';

export interface AgentsNoticeProps {
  readonly title: string;
  readonly text: string;
  readonly alert?: boolean;
  readonly children?: ReactNode;
}

export function AgentsNotice({ title, text, alert = false, children }: AgentsNoticeProps) {
  return (
    <div className="ag-notice" role={alert ? 'alert' : 'status'}>
      <span className="zero-ic" aria-hidden="true">
        <Icon name={alert ? 'warning' : 'robot'} size={18} />
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </div>
  );
}

export function AgentsFailure({
  message,
  onRetry,
}: {
  readonly message: string;
  readonly onRetry: () => void;
}) {
  return (
    <AgentsNotice alert title="Prehľad sa nepodarilo načítať" text={message}>
      <Button onClick={onRetry}>Skúsiť znova</Button>
    </AgentsNotice>
  );
}

export function AgentsLoading() {
  return <AgentsNotice title="Načítavam agentov" text="Zisťujem, čo práve robia." />;
}

export function AgentsHidden({ source }: { readonly source: AgentSourceKind | null }) {
  const title =
    source === null ? 'Všetky zdroje agentov sú skryté' : `${SOURCE_NAME[source]} je skrytý`;
  return (
    <AgentsNotice title={title} text="Skryté zdroje Relay nečíta. Zobraziť ich môžeš v Zdrojoch.">
      <Button
        onClick={() => {
          selectFolder(SOURCES);
        }}
      >
        Spravovať zdroje
      </Button>
    </AgentsNotice>
  );
}
