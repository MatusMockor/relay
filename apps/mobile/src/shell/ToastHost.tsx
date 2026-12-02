import type { ToastEntry } from '../state/toast-list';
import { runToastAction, useToastStore } from '../state/toast-store';
import { useToastHeight } from './use-toast-height';

function ToastCard({ toast: { id, message, action } }: { readonly toast: ToastEntry }) {
  return (
    <div className="m-toast">
      <span>{message}</span>
      {action === null ? null : (
        <button
          type="button"
          aria-label={`${action.label}: ${action.about}`}
          onClick={() => {
            runToastAction(id);
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

export function ToastHost() {
  const toasts = useToastStore((state) => state.toasts);
  const region = useToastHeight(toasts);
  return (
    <div
      ref={region}
      className="m-toasts"
      aria-live="polite"
      aria-atomic="false"
      aria-relevant="additions"
    >
      <div className="m-toast-stack">
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} />
        ))}
      </div>
    </div>
  );
}
