import { Button, Icon, type StrokeIconName } from '@relay/ui';
import { openLauncher, type LauncherTarget } from '../launcher/launcher-store';
import { useLauncherEnabled } from '../launcher/use-launcher-client';

export interface PreviewActionsProps {
  readonly label: string;
  readonly icon: StrokeIconName;
  readonly handOver: LauncherTarget | null;
  readonly onOpen: () => void;
}

export function PreviewActions({ label, icon, handOver, onOpen }: PreviewActionsProps) {
  const launcher = useLauncherEnabled();
  return (
    <div className="nx-acts">
      <Button variant="primary" onClick={onOpen}>
        <Icon name={icon} size={14} />
        {label}
      </Button>
      {launcher && handOver !== null ? (
        <Button
          onClick={() => {
            openLauncher(handOver);
          }}
        >
          <Icon name="robot" size={15} />
          Odovzdať agentovi
        </Button>
      ) : null}
    </div>
  );
}
