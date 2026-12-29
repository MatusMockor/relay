import { clsx } from 'clsx';
import { Icon } from '../icons/Icon';
import { Kbd } from './Kbd';

export interface ToastAction {
  readonly label: string;
  readonly run: () => void;
}

export interface ToastProps {
  readonly message: string;
  readonly detail?: string;
  readonly action?: ToastAction;
  readonly onUndo?: () => void;
  readonly onClose?: () => void;
}

export function Toast({ message, detail, action, onUndo, onClose }: ToastProps) {
  const plain = onUndo === undefined && action === undefined && onClose === undefined;
  return (
    <div className={clsx('toast', plain && 'plain')} role="status" aria-live="polite">
      <span>
        {message}
        {detail === undefined ? null : <small className="detail">{detail}</small>}
      </span>
      {onUndo === undefined ? null : (
        <>
          <span className="dt">·</span>
          <button type="button" className="u" onClick={onUndo}>
            Späť <Kbd keys={['Z']} />
          </button>
        </>
      )}
      {action === undefined ? null : (
        <button type="button" className="u" onClick={action.run}>
          {action.label}
        </button>
      )}
      {onClose === undefined ? null : (
        <button type="button" className="x" aria-label="Zavrieť oznámenie" onClick={onClose}>
          <Icon name="x" size={13} />
        </button>
      )}
    </div>
  );
}
