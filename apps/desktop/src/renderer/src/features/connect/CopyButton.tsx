import { Button } from '@relay/ui';
import { showToast } from '../../state/toast-store';

export interface CopyButtonProps {
  readonly text: string;
  readonly copied: string;
  readonly children: string;
}

export function CopyButton({ text, copied, children }: CopyButtonProps) {
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(copied);
    } catch {
      showToast('Kopírovanie sa nepodarilo');
    }
  };
  return (
    <Button
      onClick={() => {
        void copy();
      }}
    >
      {children}
    </Button>
  );
}
