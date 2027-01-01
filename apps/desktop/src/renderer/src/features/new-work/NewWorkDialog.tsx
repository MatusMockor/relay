import type { AgentSourceKind } from '@relay/shared';
import { Icon, IconButton, Sheet } from '@relay/ui';
import { setUi } from '../../state/ui-store';

export const NEW_WORK_TITLE = 'Nová práca';

export interface NewWorkDialogProps {
  readonly source: AgentSourceKind | null;
}

const close = (): void => {
  setUi({ overlay: null });
};

export function NewWorkDialog({ source }: NewWorkDialogProps) {
  return (
    <Sheet label={NEW_WORK_TITLE} className="nw" onClose={close}>
      <header className="nw-head" data-source={source ?? undefined}>
        <Icon name="robot" size={16} />
        <h3>{NEW_WORK_TITLE}</h3>
        <IconButton label="Zavrieť" shortcut={['Esc']} onClick={close}>
          <Icon name="x" />
        </IconButton>
      </header>
    </Sheet>
  );
}
