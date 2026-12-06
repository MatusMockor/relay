import type { ThreadActionId } from '@relay/client/mobile';
import { Icon, type StrokeIconName } from '@relay/ui';

export interface ThreadActionsProps {
  readonly actions: readonly ThreadActionId[];
  readonly onAction: (action: ThreadActionId) => void;
}

const META: Readonly<
  Record<ThreadActionId, { readonly label: string; readonly icon: StrokeIconName }>
> = {
  done: { label: 'Hotovo', icon: 'check' },
  remind: { label: 'Pripomenúť', icon: 'clock' },
  return: { label: 'Vrátiť do Doručenej pošty', icon: 'inbox' },
  reply: { label: 'Odpovedať', icon: 'reply' },
};

export function ThreadActions({ actions, onAction }: ThreadActionsProps) {
  if (actions.length === 0) {
    return null;
  }
  return (
    <div className="m-thread-actions" role="group" aria-label="Akcie konverzácie">
      {actions.map((action) => (
        <button
          key={action}
          type="button"
          className={action}
          aria-haspopup={action === 'remind' ? 'dialog' : undefined}
          onClick={() => {
            onAction(action);
          }}
        >
          <Icon name={META[action].icon} size={18} />
          <span>{META[action].label}</span>
        </button>
      ))}
    </div>
  );
}
