import { accountLabel, messageCountLabel, stateLabel } from '@relay/client/mobile';
import { useOwnEmails } from '@relay/client/react';
import type { ThreadDetail } from '@relay/shared';
import { AccountSquare } from '@relay/ui';
import { type RefObject, useState } from 'react';
import { useDependencies } from '../composition/dependencies-context';
import { accountLike } from '../mail/account-display';
import { ReminderSheet } from '../mail/ReminderSheet';
import { ThreadSubject } from '../mail/ThreadSubject';
import { useAccountScope } from '../mail/use-account-scope';
import { useCompletions } from '../state/completion-store';
import type { MobileTab } from '../state/mobile-ui-store';
import { MessageCard } from './MessageCard';
import { type ThreadActionId, threadActions } from './thread-actions';
import { ThreadActions } from './ThreadActions';
import { useOpenMessages } from './use-open-messages';
import { useThreadCommands } from './use-thread-commands';

export interface ThreadContentProps {
  readonly detail: ThreadDetail;
  readonly origin: MobileTab;
  readonly heading: RefObject<HTMLHeadingElement | null>;
}

const NO_ACTIONS: readonly ThreadActionId[] = [];

function ThreadMeta({ detail: { thread, messages } }: Pick<ThreadContentProps, 'detail'>) {
  const { now } = useDependencies();
  const { accounts } = useAccountScope();
  const account =
    accounts.length > 1 ? accounts.find(({ id }) => id === thread.accountId) : undefined;
  const parts = [
    account === undefined ? null : accountLabel(account, accounts),
    messageCountLabel(messages.length),
    stateLabel(thread, now()),
  ];
  return (
    <p className="m-thread-meta">
      {account === undefined ? null : <AccountSquare account={accountLike(account)} small />}
      <span>{parts.filter((part) => part !== null).join(', ')}</span>
    </p>
  );
}

export function ThreadContent({ detail, origin, heading }: ThreadContentProps) {
  const { thread, messages } = detail;
  const { emails, ready } = useOwnEmails();
  const { isOpen, toggle } = useOpenMessages(messages);
  const commands = useThreadCommands(thread.id, origin, emails);
  const busy = useCompletions(({ phases }) => phases.has(thread.id));
  const [reminding, setReminding] = useState(false);
  const allowed = ready && !busy ? threadActions(detail, emails) : NO_ACTIONS;
  const actions = allowed.filter((action) => action !== 'reply' || emails.size > 0);
  const canRemind = actions.includes('remind');
  if (reminding && !canRemind) {
    setReminding(false);
  }
  const handlers: Readonly<Record<ThreadActionId, () => void>> = {
    done: commands.done,
    return: commands.returnToInbox,
    remind: () => {
      setReminding(true);
    },
    reply: commands.reply,
  };
  const last = messages.at(-1);
  return (
    <>
      <div className="m-thread-scroll">
        <h1 ref={heading} tabIndex={-1} className="m-thread-subject">
          <ThreadSubject thread={thread} />
        </h1>
        <ThreadMeta detail={detail} />
        <div className="m-messages">
          {messages.map((message) => (
            <MessageCard
              key={message.id}
              message={message}
              ownEmails={emails}
              open={isOpen(message.id)}
              onToggle={
                message === last
                  ? undefined
                  : () => {
                      toggle(message.id);
                    }
              }
            />
          ))}
        </div>
      </div>
      <ThreadActions
        actions={actions}
        onAction={(action) => {
          handlers[action]();
        }}
      />
      {reminding && canRemind ? (
        <ReminderSheet
          thread={thread}
          onPick={commands.remind}
          onClose={() => {
            setReminding(false);
          }}
        />
      ) : null}
    </>
  );
}
