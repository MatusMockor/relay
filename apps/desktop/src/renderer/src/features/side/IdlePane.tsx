import { useMailActions } from '../mail/MailActionsProvider';
import { openThread, selectScope } from '../mail/navigation';
import { useAccountsModel } from '../mail/use-accounts-model';
import { capitalize, describeWhen, dm, WEEKDAYS } from '@relay/client';
import { useTasks, useThreadList } from '@relay/client/react';
import { AccountSquare, Icon } from '@relay/ui';
import { accountLike } from '../mail/use-accounts-model';
import { useMailPresence } from '../sources/use-mail-presence';
import { MiniSection } from './Mini';

interface DayHeadProps {
  readonly unified: boolean;
  readonly now: Date;
}

function DayHead({ unified, now }: DayHeadProps) {
  return (
    <div className="day-h">
      <span className="day-ic" aria-hidden="true">
        <Icon name="calendar" size={16} />
      </span>
      <div>
        <small>{unified ? 'Prehľad dňa, všetky účty' : 'Prehľad dňa'}</small>
        <h3>{`${capitalize(WEEKDAYS[now.getDay()] ?? '')} ${dm(now)}`}</h3>
      </div>
    </div>
  );
}

function MailDay() {
  const now = new Date();
  const model = useAccountsModel();
  const { items } = useMailActions();
  const reminders = useThreadList({ view: 'reminders' });
  const inbox = useThreadList({ view: 'inbox' });
  const tasks = useTasks();
  const open = (tasks.data?.items ?? []).filter((task) => task.state !== 'done');
  const unreadOf = (id: string) =>
    (inbox.data?.items ?? []).filter((thread) => thread.accountId === id && thread.unread).length;
  return (
    <>
      <DayHead unified={model.unified} now={now} />
      {items.length > 0 || open.length > 0 ? null : (
        <p className="day-lead">Dnes už nič nečaká. Pekný zvyšok dňa.</p>
      )}
      {model.unified ? (
        <MiniSection
          title="Neprečítané podľa účtu"
          rows={model.accounts.map((account) => ({
            key: account.id,
            left: (
              <span className="dot-l">
                <AccountSquare account={accountLike(account)} small />
                {account.displayName}
              </span>
            ),
            right: String(unreadOf(account.id)),
            onClick: () => {
              selectScope(account.id);
            },
          }))}
        />
      ) : null}
      <MiniSection
        title="Pripomenuté"
        rows={(reminders.data?.items ?? []).map((thread) => ({
          key: thread.id,
          left: thread.subject,
          right: thread.remindAt === null ? '' : describeWhen(new Date(thread.remindAt), now).short,
          onClick: () => {
            openThread(thread.id);
          },
        }))}
      />
      <MiniSection
        stacked
        title="Otvorené úlohy"
        rows={open.slice(0, 5).map((task) => ({
          key: task.id,
          left: (
            <>
              <span className="key">{task.jiraKey ?? ''}</span> {task.title}
            </>
          ),
          right: task.aiWhat ?? '',
          onClick:
            task.threadId === null
              ? undefined
              : () => {
                  openThread(task.threadId as NonNullable<typeof task.threadId>);
                },
        }))}
      />
    </>
  );
}

export function IdlePane() {
  return useMailPresence() === 'hidden' ? (
    <DayHead unified={false} now={new Date()} />
  ) : (
    <MailDay />
  );
}
