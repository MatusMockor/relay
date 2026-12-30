import { listTimeLabel } from '@relay/client';
import type { ThreadSummary } from '@relay/shared';
import { Avatar, Icon, Kbd } from '@relay/ui';
import { Highlight } from '../list/Highlight';
import type { Command } from './command';
import type { PaletteItem } from './palette-items';

export interface PaletteRowProps {
  readonly id: string;
  readonly item: PaletteItem;
  readonly query: string;
  readonly active: boolean;
  readonly onHover: () => void;
  readonly onRun: () => void;
}

function CommandCells({ command, query }: { readonly command: Command; readonly query: string }) {
  return (
    <>
      <span className="ic">{command.icon}</span>
      <span className="lb">
        <Highlight text={command.label} query={query} />
        {command.sub === undefined ? null : <small>{command.sub}</small>}
      </span>
      <span className="kk">
        <Kbd keys={command.keys} />
      </span>
    </>
  );
}

function ThreadCells({
  thread,
  query,
}: {
  readonly thread: ThreadSummary;
  readonly query: string;
}) {
  const [sender] = thread.participants;
  return (
    <>
      <span className="ic">
        <Avatar name={sender?.name ?? sender?.email ?? '?'} seed={sender?.email} size="sm" />
      </span>
      <span className="lb">
        {thread.jiraKey === null ? null : <span className="key">{thread.jiraKey} </span>}
        <Highlight text={thread.subject} query={query} />
        <small>
          <Highlight text={sender?.name ?? ''} query={query} />
        </small>
      </span>
      <span className="wh">{listTimeLabel(thread.lastMessageAt, new Date())}</span>
    </>
  );
}

function SearchCells({ query }: { readonly query: string }) {
  return (
    <>
      <span className="ic">
        <Icon name="search" />
      </span>
      <span className="lb">{`Hľadať „${query}“ všade`}</span>
      <span className="kk" />
    </>
  );
}

function Cells({ item, query }: Pick<PaletteRowProps, 'item' | 'query'>) {
  if (item.kind === 'search') {
    return <SearchCells query={item.query} />;
  }
  return item.kind === 'command' ? (
    <CommandCells command={item.command} query={query} />
  ) : (
    <ThreadCells thread={item.thread} query={query} />
  );
}

export function PaletteRow({ id, item, query, active, onHover, onRun }: PaletteRowProps) {
  return (
    <button
      id={id}
      type="button"
      className={active ? 'pi on' : 'pi'}
      aria-current={active || undefined}
      onMouseMove={onHover}
      onClick={onRun}
    >
      <Cells item={item} query={query} />
    </button>
  );
}
