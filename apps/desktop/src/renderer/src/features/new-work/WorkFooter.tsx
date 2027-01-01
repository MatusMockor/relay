import { Button } from '@relay/ui';
import type { ReactNode } from 'react';

export interface WorkFooterProps {
  readonly cancelLabel?: string;
  readonly disabled?: boolean;
  readonly onCancel: () => void;
  readonly children?: ReactNode;
}

export function WorkFooter({
  cancelLabel = 'Zrušiť',
  disabled = false,
  onCancel,
  children,
}: WorkFooterProps) {
  return (
    <div className="lch-foot">
      <Button variant="ghost" className="lch-cancel" disabled={disabled} onClick={onCancel}>
        {cancelLabel}
      </Button>
      {children}
    </div>
  );
}
