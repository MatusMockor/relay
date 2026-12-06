import type { ToastEntry, ToastList } from '@relay/client/mobile';
import { toastStore } from '../state/toast-store';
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
            toastStore.runAction(id);
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

export function ToastHost() {
  const toasts = toastStore.useToasts((list: ToastList) => list);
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
