import { Button } from '@relay/ui';
import { CHOICE_NOT_SAVED } from '../launcher-labels';
import { useAppContext } from '../../../data/hooks/services-context';

export interface LaunchStartedProps {
  readonly text: string;
  readonly url: string;
  readonly choiceSaved: boolean;
  readonly onClose: () => void;
}

export function LaunchStarted({ text, url, choiceSaved, onClose }: LaunchStartedProps) {
  const { platform } = useAppContext();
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
            platform.openExternal(url);
            onClose();
          }}
        >
          Otvoriť vlákno
        </Button>
      </div>
    </>
  );
}
