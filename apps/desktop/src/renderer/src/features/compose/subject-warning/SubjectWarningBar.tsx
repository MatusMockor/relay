import { Button, Icon } from '@relay/ui';
import { IS_MAC, MOD } from '../../../lib/platform-keys';
import { SendHint } from '../SendHint';

export interface SubjectWarningBarProps {
  readonly onBack: () => void;
  readonly onSend: () => void;
}

const SEND_KEYS = IS_MAC ? 'Meta+Enter' : 'Control+Enter';

export function SubjectWarningBar({ onBack, onSend }: SubjectWarningBarProps) {
  return (
    <div className="subj-warn">
      <Icon name="warning" />
      <span className="msg" role="alert">
        Správa nemá predmet.
      </span>
      <Button
        variant="ghost"
        title="Doplniť predmet (Esc)"
        aria-keyshortcuts="Escape"
        onClick={onBack}
      >
        Doplniť predmet
        <span className="btn-hint" aria-hidden="true">
          Esc
        </span>
      </Button>
      <Button
        className="warn"
        title={`Odoslať bez predmetu (${MOD}Enter)`}
        aria-keyshortcuts={SEND_KEYS}
        onClick={onSend}
      >
        Odoslať bez predmetu
        <SendHint />
      </Button>
    </div>
  );
}
