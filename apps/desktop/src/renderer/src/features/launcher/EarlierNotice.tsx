import { Button } from '@relay/ui';
import { useAppContext } from '../../data/hooks/services-context';
import type { EarlierLaunch } from './launch/use-earlier-launch';
import {
  ALREADY_STARTED_TEXT,
  CHOICE_NOT_SAVED,
  errorText,
  UNSETTLED_TEXT,
} from './launcher-labels';
import { LauncherProblem } from './LauncherProblem';

function StartedNotice({ started }: { readonly started: NonNullable<EarlierLaunch['started']> }) {
  const { platform } = useAppContext();
  return (
    <div className="lch-notice" role="status">
      <p>
        {ALREADY_STARTED_TEXT}
        {started.choiceSaved ? null : ` ${CHOICE_NOT_SAVED}`}
      </p>
      <Button
        onClick={() => {
          platform.openExternal(started.url);
        }}
      >
        Otvoriť vlákno
      </Button>
    </div>
  );
}

export function EarlierNotice({ earlier }: { readonly earlier: EarlierLaunch }) {
  const { checking, error, started, unsettled, verify } = earlier;
  if (checking) {
    return null;
  }
  if (error !== null) {
    return <LauncherProblem text={errorText(error)} reason={null} onRetry={verify} />;
  }
  return (
    <>
      {started === null ? null : <StartedNotice started={started} />}
      {unsettled ? <LauncherProblem text={UNSETTLED_TEXT} reason={null} onRetry={null} /> : null}
    </>
  );
}
