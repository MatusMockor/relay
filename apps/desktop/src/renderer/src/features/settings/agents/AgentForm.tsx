import { Button } from '@relay/ui';
import type { ReactNode } from 'react';
import { useFormFocus } from '../../connect/use-form-focus';
import type { SetupAction } from './use-agent-setup';

export interface AgentFormProps {
  readonly label: string;
  readonly submitLabel: string;
  readonly pendingLabel: string;
  readonly action: Pick<SetupAction, 'pending' | 'failure'>;
  readonly errors: unknown;
  readonly focusFirst: boolean;
  readonly onSubmit: () => void;
  readonly onCancel?: () => void;
  readonly children: ReactNode;
}

export function AgentForm({
  label,
  submitLabel,
  pendingLabel,
  action,
  errors,
  focusFirst,
  onSubmit,
  onCancel,
  children,
}: AgentFormProps) {
  const form = useFormFocus({ errors, focusFirst });
  return (
    <form
      ref={form}
      className="ts-form ag-form"
      aria-label={label}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
      {action.failure === null ? null : (
        <p className="ts-err" role="alert">
          {action.failure}
        </p>
      )}
      <div className="ts-form-acts">
        <Button type="submit" variant="primary" disabled={action.pending}>
          {action.pending ? pendingLabel : submitLabel}
        </Button>
        {onCancel === undefined ? null : <Button onClick={onCancel}>Zrušiť</Button>}
      </div>
    </form>
  );
}
