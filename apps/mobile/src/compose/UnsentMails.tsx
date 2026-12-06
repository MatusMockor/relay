import { mailSubjectOf } from '@relay/client/mobile';
import { Icon } from '@relay/ui';
import { useUnsentMails } from '../state/unsent-store';
import { openUnsent } from './mail-recovery';
import { unsentTitleOf } from './send-texts';

export function UnsentMails() {
  const unsent = useUnsentMails((state) => state.unsent);
  if (unsent.length === 0) {
    return null;
  }
  return (
    <div className="m-unsent">
      {unsent.map(({ id, mail }) => (
        <button
          key={id}
          type="button"
          aria-label={`${unsentTitleOf(mail)}, ${mailSubjectOf(mail)}, Otvoriť`}
          onClick={() => {
            openUnsent(id);
          }}
        >
          <Icon name="warning" size={18} />
          <b>{unsentTitleOf(mail)}</b>
          <span className="m-unsent-subject">{mailSubjectOf(mail)}</span>
          <span className="m-unsent-open">Otvoriť</span>
        </button>
      ))}
    </div>
  );
}
