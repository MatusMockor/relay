import type { AccountId, MailAccount } from '@relay/shared';
import { AccountSquare, Icon } from '@relay/ui';
import { useId, useState } from 'react';
import { accountLike } from '../mail/account-display';
import { SheetChoice } from '../mail/SheetChoice';
import { Sheet } from '../shell/Sheet';
import { FieldNote, type FieldNoteProps } from './FieldNote';

export interface SenderFieldProps {
  readonly accounts: readonly MailAccount[];
  readonly accountId: AccountId;
  readonly sender: MailAccount | null;
  readonly onChange: (accountId: AccountId) => void;
}

const LABEL = 'Od';

const fullName = ({ displayName, email }: MailAccount): string => `${displayName} (${email})`;

interface SenderNote {
  readonly text: string;
  readonly role: FieldNoteProps['role'];
}

const noteOf = (sender: MailAccount | null, accountId: AccountId): SenderNote | null => {
  if (sender === null) {
    return { text: 'Nie je účet, z ktorého sa dá mail odoslať.', role: 'alert' };
  }
  if (sender.id === accountId) {
    return null;
  }
  return {
    text: `Vybraný účet už neexistuje. Mail odíde z účtu ${fullName(sender)}.`,
    role: 'status',
  };
};

function SenderName({ id, sender }: { readonly id?: string; readonly sender: MailAccount }) {
  return (
    <span id={id} className="m-sender">
      <AccountSquare account={accountLike(sender)} small />
      <span>{sender.displayName}</span> <small>{sender.email}</small>
    </span>
  );
}

export function SenderField({ accounts, accountId, sender, onChange }: SenderFieldProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const note = noteOf(sender, accountId);
  const close = () => {
    setOpen(false);
  };
  return (
    <div className="m-field">
      <label id={`${id}-label`} htmlFor={id}>
        {LABEL}
      </label>
      {sender !== null && accounts.length > 1 ? (
        <button
          id={id}
          type="button"
          className="m-sender-button"
          aria-labelledby={`${id}-label ${id}-value`}
          aria-expanded={open}
          onClick={() => {
            setOpen(true);
          }}
        >
          <SenderName id={`${id}-value`} sender={sender} />
          <Icon name="down" size={14} />
        </button>
      ) : null}
      {sender !== null && accounts.length === 1 ? (
        <div className="m-sender-text" role="group" aria-labelledby={`${id}-label`}>
          <SenderName sender={sender} />
        </div>
      ) : null}
      {note === null ? null : (
        <FieldNote className="m-sender-note" text={note.text} role={note.role} />
      )}
      {open ? (
        <Sheet title={LABEL} onClose={close}>
          {accounts.map((account) => (
            <SheetChoice
              key={account.id}
              icon={<AccountSquare account={accountLike(account)} />}
              label={fullName(account)}
              selected={account.id === sender?.id}
              onSelect={() => {
                onChange(account.id);
                close();
              }}
            />
          ))}
        </Sheet>
      ) : null}
    </div>
  );
}
