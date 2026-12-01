import { runToastAction, type ToastEntry, useToastStore } from '../state/toast-store';
import { useToastHeight } from './use-toast-height';

function ToastCard({ toast }: { readonly toast: ToastEntry }) {
  const card = useToastHeight();
  return (
    <div ref={card} className="m-toast">
      <span>{toast.message}</span>
      {toast.action === null ? null : (
        <button
          type="button"
          onClick={() => {
            runToastAction(toast.id);
          }}
        >
          {toast.action.label}
        </button>
      )}
    </div>
  );
}

export function ToastHost() {
  const toast = useToastStore((state) => state.toast);
  return (
    <div className="m-toasts" aria-live="polite">
      {toast === null ? null : <ToastCard key={toast.id} toast={toast} />}
    </div>
  );
}
