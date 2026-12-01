import { Icon } from '@relay/ui';
import { useUnsentMails } from '../state/unsent-store';
import { openUnsent } from './mail-recovery';

const subjectOf = (subject: string): string => (subject.trim() === '' ? '(bez predmetu)' : subject);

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
          aria-label={`Neodoslaný mail, ${subjectOf(mail.session.content.subject)}, Otvoriť`}
          onClick={() => {
            openUnsent(id);
          }}
        >
          <Icon name="warning" size={18} />
          <b>Neodoslaný mail</b>
          <span className="m-unsent-subject">{subjectOf(mail.session.content.subject)}</span>
          <span className="m-unsent-open">Otvoriť</span>
        </button>
      ))}
    </div>
  );
}
