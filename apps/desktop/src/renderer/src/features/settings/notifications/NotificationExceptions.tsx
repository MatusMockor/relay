import { useLabels, useSplits } from '@relay/client/react';
import { useAccountsModel } from '../../mail/use-accounts-model';
import { SettingsGroup } from '../SettingsGroup';
import { type ExceptionCatalog, exceptionDisplay } from './exception-display';
import { NotificationExceptionAdd } from './NotificationExceptionAdd';
import { NotificationExceptionRow } from './NotificationExceptionRow';
import { useNotificationExceptions } from './use-notification-exceptions';

const useExceptionCatalog = (): ExceptionCatalog => {
  const labels = useLabels();
  const splits = useSplits();
  const accounts = useAccountsModel();
  return {
    labels: labels.data ?? [],
    splits: splits.data ?? [],
    accountName: accounts.accountName,
    multiAccount: accounts.multi,
  };
};

export function NotificationExceptions() {
  const exceptions = useNotificationExceptions();
  const catalog = useExceptionCatalog();
  return (
    <section aria-label="Výnimky">
      <SettingsGroup title="Výnimky" />
      <p className="sh-note">
        Pošta, ktorá sedí na pravidlo nižšie, sa riadi ním namiesto hlavného režimu.
      </p>
      {exceptions.loaded && exceptions.items.length === 0 ? (
        <p className="sh-note">
          Zatiaľ nemáš žiadne výnimky. Pridaj napríklad priečinok so správami zo Sentry a nastav mu
          Nikdy.
        </p>
      ) : null}
      {exceptions.items.length > 0 ? (
        <ul className="ntf-list" aria-label="Výnimky z notifikácií">
          {exceptions.items.map((exception) => (
            <NotificationExceptionRow
              key={exception.id}
              exception={exception}
              display={exceptionDisplay(exception.target, catalog)}
              disabled={!exceptions.writable}
              onMode={(mode) => {
                exceptions.put(exception.target, mode);
              }}
              onRemove={() => {
                exceptions.remove(exception.id);
              }}
            />
          ))}
        </ul>
      ) : null}
      <NotificationExceptionAdd
        catalog={catalog}
        ready={exceptions.loaded}
        writable={exceptions.writable}
        onAdd={exceptions.put}
      />
    </section>
  );
}
