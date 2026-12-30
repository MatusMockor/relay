import type { MailAccount } from '@relay/shared';
import { AccountSquare, Icon, IconButton, Kbd } from '@relay/ui';
import { accountLike } from '../mail/use-accounts-model';
import { ComposeSizeToggle } from './ComposeSizeToggle';

export interface ComposeHeaderProps {
  readonly title: string;
  readonly account: MailAccount | undefined;
  readonly senderGone: boolean;
  readonly onClose: () => void;
  readonly onPickAccount: (button: HTMLElement) => void;
}

export function ComposeHeader({
  title,
  account,
  senderGone,
  onClose,
  onPickAccount,
}: ComposeHeaderProps) {
  return (
    <>
      <div className="nm-h">
        <b>{title}</b>
        <span className="sp" />
        <span className="nm-hint">
          <Kbd keys={['Esc']} /> uloží do Konceptov
        </span>
        <ComposeSizeToggle />
        <IconButton label="Zavrieť a uložiť" onClick={onClose}>
          <Icon name="x" />
        </IconButton>
      </div>
      <div className="nm-f">
        <span className="lb">Od</span>
        {senderGone ? (
          <button
            type="button"
            id="nm-from"
            className="from-btn"
            aria-haspopup="menu"
            aria-label="Odosielateľ už nie je pripojený. Vybrať účet"
            onClick={(event) => {
              onPickAccount(event.currentTarget);
            }}
          >
            <span>Vybrať účet</span>
            <Icon name="down" />
          </button>
        ) : null}
        {account === undefined ? null : (
          <button
            type="button"
            id="nm-from"
            className="from-btn"
            aria-haspopup="menu"
            aria-label={`Od: ${account.displayName}, ${account.email}. Zmeniť účet`}
            onClick={(event) => {
              onPickAccount(event.currentTarget);
            }}
          >
            <AccountSquare account={accountLike(account)} small />
            <span>{account.displayName}</span>
            <small>{account.email}</small>
            <Icon name="down" />
          </button>
        )}
      </div>
    </>
  );
}
