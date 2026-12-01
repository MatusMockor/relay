import { Icon, type StrokeIconName } from '@relay/ui';
import type { ThreadActionId } from './thread-actions';

export interface ThreadActionsProps {
  readonly actions: readonly ThreadActionId[];
  readonly onAction: (action: ThreadActionId) => void;
}

type ShownAction = Exclude<ThreadActionId, 'reply'>;

const META: Readonly<
  Record<ShownAction, { readonly label: string; readonly icon: StrokeIconName }>
> = {
  done: { label: 'Hotovo', icon: 'check' },
  remind: { label: 'Pripomenúť', icon: 'clock' },
  return: { label: 'Vrátiť do Doručenej pošty', icon: 'inbox' },
};

const isShown = (action: ThreadActionId): action is ShownAction => action !== 'reply';

export function ThreadActions({ actions, onAction }: ThreadActionsProps) {
  const shown = actions.filter(isShown);
  if (shown.length === 0) {
    return null;
  }
  return (
    <div className="m-thread-actions" role="group" aria-label="Akcie konverzácie">
      {shown.map((action) => (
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
