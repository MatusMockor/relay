import { Toast } from '@relay/ui';
import { undoLast, useToastStore } from '../../state/toast-store';
import { useRecoveredTexts } from '../mail/recovery/use-recovered-texts';
import { useReturnedSends } from '../mail/use-returned-sends';

export function Toasts() {
  const { toast, failure } = useToastStore();
  const recovered = useRecoveredTexts();
  const returned = useReturnedSends();
  return (
    <div className="toasts">
      {[...recovered, ...returned].map(({ key, message, action, close }) => (
        <Toast key={key} message={message} action={action} onClose={close} />
      ))}
      {failure === null ? null : (
        <Toast key={failure.id} message={failure.message} detail={failure.detail} />
      )}
      {toast === null ? null : (
        <Toast key={toast.id} message={toast.message} onUndo={toast.undo ? undoLast : undefined} />
      )}
    </div>
  );
}
