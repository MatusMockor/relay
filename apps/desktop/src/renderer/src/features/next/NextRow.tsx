import { listTimeLabel } from '@relay/client';
import type { MailAccount, SourceKey } from '@relay/shared';
import { cx, Icon } from '@relay/ui';
import type { ReactNode } from 'react';
import { isOutdated } from '../agents/outdated-runs';
import { SourceLogo } from '../connect/SourceLogo';
import { snippetOf } from './message-snippet';
import type { MailItem, MessageItem, NextItem, RunItem } from './next-item';
import {
  accountLabel,
  messageKind,
  messagePlace,
  OUTDATED_LABEL,
  RUN_STATE,
  runPlace,
  senderOf,
  subjectOf,
} from './next-labels';
import { SenderAvatar } from './SenderAvatar';

export const rowIdOf = (key: string): string => `next-${key}`;

interface RowParts {
  readonly image: ReactNode;
  readonly title: ReactNode;
  readonly second: ReactNode;
  readonly state: ReactNode;
}

function SourceTile({ source }: { readonly source: SourceKey }) {
  return (
    <span className={`nx-tile nx-tile-${source}`}>
      <SourceLogo source={source} size={18} />
    </span>
  );
}

const messageParts = (item: MessageItem): RowParts => {
  const { message, isMention, entry } = item;
  return {
    image: <SenderAvatar message={message} provider={entry.connection.provider} />,
    title: (
      <>
        <b>{message.authorName}</b>
        <SourceLogo source="slack" size={13} />
        <span className="sr-only">, Slack,</span>
        <span className="nx-place">{messagePlace(item)}</span>
      </>
    ),
    second: snippetOf(message, entry.connection.selfMemberId).map(({ text, isMe }, index) =>
      isMe ? (
        <span key={index} className="nx-me">
          {text}
        </span>
      ) : (
        text
      ),
    ),
    state: (
      <span className="nx-state nx-state-message">
        {isMention ? <b aria-hidden="true">@</b> : <Icon name="bubble" size={14} />}
        {messageKind(item)}
      </span>
    ),
  };
};

const runParts = (item: RunItem): RowParts => {
  const { tone, label } = RUN_STATE[item.run.state];
  return {
    image: <SourceTile source={item.fromDiscord ? 'discord' : item.run.source} />,
    title: (
      <>
        <b>{item.run.title}</b>
        {isOutdated(item.run) ? <span className="chip nx-old">{OUTDATED_LABEL}</span> : null}
      </>
    ),
    second: runPlace(item),
    state: (
      <span className={`nx-state nx-state-${tone}`}>
        <i aria-hidden="true" />
        {label}
      </span>
    ),
  };
};

const mailParts = ({ thread }: MailItem, account: MailAccount | undefined): RowParts => ({
  image: <SourceTile source="mail" />,
  title: (
    <>
      <b>{senderOf(thread)}</b>
      <span className="nx-place">{accountLabel(account)}</span>
    </>
  ),
  second: subjectOf(thread),
  state: null,
});

const partsOf = (item: NextItem, account: MailAccount | undefined): RowParts => {
  if (item.kind === 'message') {
    return messageParts(item);
  }
  return item.kind === 'run' ? runParts(item) : mailParts(item, account);
};

export interface NextRowProps {
  readonly item: NextItem;
  readonly account: MailAccount | undefined;
  readonly selected: boolean;
  readonly now: Date;
  readonly onSelect: (item: NextItem) => void;
  readonly onOpen: (item: NextItem) => void;
}

export function NextRow({ item, account, selected, now, onSelect, onOpen }: NextRowProps) {
  const { image, title, second, state } = partsOf(item, account);
  return (
    <div
      id={rowIdOf(item.key)}
      className={cx('nx-row', selected && 'sel')}
      role="option"
      aria-selected={selected}
      onClick={() => {
        onSelect(item);
      }}
      onDoubleClick={() => {
        onOpen(item);
      }}
    >
      {image}
      <span className="nx-text">
        <span className="nx-title">{title}</span>
        <span className="nx-second">{second}</span>
      </span>
      {state}
      <time dateTime={item.at}>{listTimeLabel(item.at, now)}</time>
    </div>
  );
}
