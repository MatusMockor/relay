import { MAX_CHAT_TEXT_LENGTH } from '@relay/shared';
import { Button } from '@relay/ui';
import type { ComposerState } from '../state/composer-store';
import { isTooLong } from './deliver-message';

export interface ComposerNoticeProps {
  readonly state: ComposerState;
  readonly onResend: () => void;
  readonly onDiscard: () => void;
}

export function ComposerNotice({ state, onResend, onDiscard }: ComposerNoticeProps) {
  const { send, text } = state;
  if (send.kind === 'uncertain') {
    return (
      <div className="cm-unsure" role="alert">
        <p>
          <b>Neisté odoslanie.</b> Slack nepotvrdil, či správa odišla. Pozri sa do konverzácie, kým
          ju pošleš znova.
        </p>
        <div className="cm-unsure-f">
          <Button onClick={onDiscard}>Odišla, zahodiť text</Button>
          <Button onClick={onResend}>Poslať znova</Button>
        </div>
      </div>
    );
  }
  if (send.kind === 'failed') {
    return <p className="cm-bad" role="alert">{`Správa sa neodoslala: ${send.message}`}</p>;
  }
  if (isTooLong(text)) {
    return (
      <p className="cm-bad" role="alert">
        {`Správa je dlhšia ako ${String(MAX_CHAT_TEXT_LENGTH)} znakov.`}
      </p>
    );
  }
  return null;
}
