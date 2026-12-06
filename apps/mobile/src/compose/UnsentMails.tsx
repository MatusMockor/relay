import { mailSubjectOf } from '@relay/client/mobile';
import { Icon } from '@relay/ui';
import { useUnsentMails } from '../state/unsent-store';
import { openUnsent } from './mail-recovery';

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
          aria-label={`Neodoslaný mail, ${mailSubjectOf(mail)}, Otvoriť`}
          onClick={() => {
            openUnsent(id);
          }}
        >
          <Icon name="warning" size={18} />
          <b>Neodoslaný mail</b>
          <span className="m-unsent-subject">{mailSubjectOf(mail)}</span>
          <span className="m-unsent-open">Otvoriť</span>
        </button>
      ))}
    </div>
  );
}
