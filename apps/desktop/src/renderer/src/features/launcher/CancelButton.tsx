import { Button } from '@relay/ui';
import { CANCEL_LABEL } from './launcher-labels';

export interface CancelButtonProps {
  readonly disabled: boolean;
  readonly onCancel: () => void;
}

export function CancelButton({ disabled, onCancel }: CancelButtonProps) {
  return (
    <Button className="lch-cancel" disabled={disabled} onClick={onCancel}>
      {CANCEL_LABEL}
    </Button>
  );
}
