import { Button, Icon } from '@relay/ui';
import type { ReactNode } from 'react';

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
