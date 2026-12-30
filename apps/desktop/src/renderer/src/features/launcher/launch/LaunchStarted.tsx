import { Button } from '@relay/ui';
import { CHOICE_NOT_SAVED } from '../launcher-labels';
import { t3ThreadAt } from '../../agents/t3-thread';
import { useOpenT3Thread } from '../../agents/use-open-t3-thread';

export interface LaunchStartedProps {
  readonly text: string;
  readonly url: string;
  readonly choiceSaved: boolean;
  readonly onClose: () => void;
}

export function LaunchStarted({ text, url, choiceSaved, onClose }: LaunchStartedProps) {
  const openThread = useOpenT3Thread();
  return (
    <>
      <p className="lch-lead" role="status">
        {text}
      </p>
      {choiceSaved ? null : <p className="lch-note">{CHOICE_NOT_SAVED}</p>}
      <div className="lch-foot">
        <Button
          variant="primary"
          autoFocus
          onClick={() => {
            openThread(t3ThreadAt(url));
            onClose();
          }}
        >
          Otvoriť vlákno
        </Button>
      </div>
    </>
  );
}
