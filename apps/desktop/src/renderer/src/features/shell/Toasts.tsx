import { Toast } from '@relay/ui';
import { dismissNotice, type NoticeEntry, useNoticeStore } from '../../state/notice-store';
import { undoLast, useToastStore } from '../../state/toast-store';

function NoticeToast({ notice }: { readonly notice: NoticeEntry }) {
  const { id, message, action } = notice;
  const close = () => {
    dismissNotice(id);
  };
  return (
    <Toast
      message={message}
      action={
        action === undefined
          ? undefined
          : {
              label: action.label,
              run: () => {
                close();
                action.run();
              },
            }
      }
      onClose={close}
    />
  );
}

export function Toasts() {
  const { toast, failure } = useToastStore();
  const notices = useNoticeStore((state) => state.notices);
  return (
    <div className="toasts">
      {notices.map((notice) => (
        <NoticeToast key={notice.id} notice={notice} />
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
