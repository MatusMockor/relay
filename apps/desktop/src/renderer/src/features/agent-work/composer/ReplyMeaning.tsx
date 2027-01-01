import { ActButton } from '../ActButton';

const PLAIN_REPLY = 'Správa sa už len pridá, nič iné neurobí.';

export interface ReplyMeaningProps {
  readonly notice: string | null;
  readonly changed: boolean;
  readonly onSeen: () => void;
}

export function ReplyMeaning({ notice, changed, onSeen }: ReplyMeaningProps) {
  if (changed) {
    return (
      <div className="cm-unsure" role="alert">
        <p>
          <b>Medzitým sa zmenilo, čo správa urobí.</b> {notice ?? PLAIN_REPLY}
        </p>
        <div className="cm-unsure-f">
          <ActButton onClick={onSeen}>Rozumiem</ActButton>
        </div>
      </div>
    );
  }
  return notice === null ? null : (
    <p className="cm-note" role="status">
      {notice}
    </p>
  );
}
