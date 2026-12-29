import { Button } from '@relay/ui';
import { useAppContext } from '../../../data/hooks/services-context';
import { startedText } from '../launcher-labels';
import type { LaunchPhase } from './use-launch';

export interface LaunchStartedProps {
  readonly phase: Extract<LaunchPhase, { readonly name: 'started' }>;
  readonly onClose: () => void;
}

export function LaunchStarted({ phase, onClose }: LaunchStartedProps) {
  const { platform } = useAppContext();
  return (
    <>
      <p className="lch-lead" role="status">
        {startedText(phase.request.projectTitle)}
      </p>
      {phase.choiceSaved ? null : <p className="lch-note">Voľbu sa nepodarilo zapamätať.</p>}
      <div className="lch-foot">
        <Button
          variant="primary"
          autoFocus
          onClick={() => {
            platform.openExternal(phase.url);
            onClose();
          }}
        >
          Otvoriť vlákno
        </Button>
      </div>
    </>
  );
}
