import type { ChatConversationEntry } from '@relay/client';
import type { ChatSearchHit } from '@relay/shared';
import { Icon } from '@relay/ui';
import { MarkedText } from '../../list/Highlight';
import { conversationIcon } from '../../sources/conversation-icon';
import { PaletteOption } from '../PaletteOption';
import { searchDateLabel } from '../search-date';
import { excerptOf, wordMarks } from './word-marks';

export interface ChatResultRowProps {
  readonly id: string;
  readonly hit: ChatSearchHit;
  readonly entry: ChatConversationEntry | undefined;
  readonly query: string;
  readonly active: boolean;
  readonly now: Date;
  readonly onHover: () => void;
  readonly onPick: () => void;
}

function Matched({ text, query }: { readonly text: string; readonly query: string }) {
  return <MarkedText text={text} marks={wordMarks(text, query)} />;
}

const isReply = ({ threadTs, ts }: ChatSearchHit): boolean => threadTs !== null && threadTs !== ts;

export function ChatResultRow({
  id,
  hit,
  entry,
  query,
  active,
  now,
  onHover,
  onPick,
}: ChatResultRowProps) {
  const kind = entry?.conversation.kind ?? 'channel';
  return (
    <PaletteOption
      id={id}
      active={active}
      className="spal-row spal-msg"
      onHover={onHover}
      onPick={onPick}
    >
      <span className="w">
        <Matched text={hit.authorName} query={query} />
      </span>
      <span className="l">
        <span className="spal-conv">
          <Icon name={conversationIcon(kind)} size={12} />
          <span>{hit.conversationName}</span>
        </span>
        <span className="n">
          <Matched text={excerptOf(hit.text, query)} query={query} />
        </span>
      </span>
      <span className="d">
        {isReply(hit) ? <span className="spal-srv">vlákno</span> : null}
        <span className="spal-ws">{entry?.connection.workspaceName ?? 'Slack'}</span>
        <time dateTime={hit.sentAt}>{searchDateLabel(hit.sentAt, now)}</time>
      </span>
    </PaletteOption>
  );
}
