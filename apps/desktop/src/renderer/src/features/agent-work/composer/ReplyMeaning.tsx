import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';

const PLAIN_REPLY = 'Správa sa už len pridá, nič iné neurobí.';
const NEW_ADDRESS = 'Správa pôjde na tú novú.';

const sayMoved = (notice: string | null) => (
  <>
    <b>Zdroj má medzitým inú adresu.</b>{' '}
    {notice === null ? NEW_ADDRESS : `${NEW_ADDRESS} ${notice}`}
  </>
);

const sayChanged = (notice: string | null) => (
  <>
    <b>Medzitým sa zmenilo, čo správa urobí.</b> {notice ?? PLAIN_REPLY}
  </>
);

export interface ReplyMeaningProps {
  readonly replyKey: string;
  readonly notice: string | null;
  readonly changed: boolean;
  readonly moved: boolean;
  readonly onSeen: () => void;
}

export function ReplyMeaning({ replyKey, notice, changed, moved, onSeen }: ReplyMeaningProps) {
  if (changed) {
    return (
      <div className="cm-unsure" role="alert">
        <p>{moved ? sayMoved(notice) : sayChanged(notice)}</p>
        <div className="cm-unsure-f">
          <ActButton meaning={meaningOf('seen', replyKey)} onClick={onSeen}>
            Rozumiem
          </ActButton>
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
