import { Icon, IconButton, Sheet } from '@relay/ui';
import { LaunchStarted } from './launch/LaunchStarted';
import type { LauncherClient } from './launcher-client';
import { LAUNCHER_TITLE } from './launcher-labels';
import type { LauncherOpening } from './launcher-store';
import { LauncherForm } from './LauncherForm';
import { offersScope } from './source/launch-scope';
import { useLauncherDialog } from './use-launcher-dialog';

export interface LauncherDialogProps {
  readonly client: LauncherClient;
  readonly opening: LauncherOpening;
  readonly onClose: () => void;
}

export function LauncherDialog({ client, opening, onClose }: LauncherDialogProps) {
  const model = useLauncherDialog(client, opening);
  const { phase } = model;
  const onKey = (event: KeyboardEvent): boolean => {
    if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey)) {
      return false;
    }
    event.preventDefault();
    if (!event.repeat) {
      model.startByShortcut();
    }
    return true;
  };
  return (
    <Sheet label={LAUNCHER_TITLE} className="lch" onClose={onClose} onKey={onKey}>
      <header className="lch-head">
        <Icon name="robot" size={16} />
        <h3>{LAUNCHER_TITLE}</h3>
        <IconButton label="Zavrieť" shortcut={['Esc']} onClick={onClose}>
          <Icon name="x" />
        </IconButton>
      </header>
      {phase.name === 'started' ? (
        <LaunchStarted
          text={phase.text}
          url={phase.url}
          choiceSaved={phase.choiceSaved}
          onClose={onClose}
        />
      ) : (
        <LauncherForm model={model} withScope={offersScope(opening.target)} onCancel={onClose} />
      )}
    </Sheet>
  );
}
