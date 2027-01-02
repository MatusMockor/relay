import type { ReactNode } from 'react';
import { ListEdge } from './ListEdge';
import type { FeedView } from './use-feed-virtualizer';
import { useIsNewest } from './use-is-newest';
import type { OlderMessages } from './use-older-messages';

export interface FeedReturn {
  readonly label: string;
  readonly toEnd: boolean;
  readonly onReturn: () => void;
}

export interface FeedFrameProps {
  readonly label: string;
  readonly feed: FeedView;
  readonly older: OlderMessages;
  readonly onNewest?: (() => void) | undefined;
  readonly back?: FeedReturn | null;
  readonly renderRow: (index: number) => ReactNode;
}

export function FeedFrame({
  label,
  feed,
  older,
  onNewest,
  back = null,
  renderRow,
}: FeedFrameProps) {
  const { scrollRef, virtualizer, items } = feed;
  const isNewest = useIsNewest(virtualizer) && onNewest === undefined;
  return (
    <div className="cm-wrap">
      <ListEdge older={older} />
      <div className="cm-list" ref={scrollRef}>
        <div
          className="cm-items"
          role="feed"
          aria-label={label}
          aria-busy={older.loading}
          style={{ height: virtualizer.getTotalSize() }}
        >
          {items.map((item) => {
            const row = renderRow(item.index);
            return row === null ? null : (
              <div
                key={item.key}
                ref={virtualizer.measureElement}
                data-index={item.index}
                className="cm-slot"
                style={{ top: item.start }}
              >
                {row}
              </div>
            );
          })}
        </div>
      </div>
      <div className="cm-jumps">
        {back === null ? null : (
          <button type="button" className="btn" onClick={back.onReturn}>
            {back.label}
          </button>
        )}
        {isNewest || back?.toEnd === true ? null : (
          <button
            type="button"
            className="btn"
            onClick={
              onNewest ??
              (() => {
                virtualizer.scrollToEnd();
              })
            }
          >
            Na najnovšie
          </button>
        )}
      </div>
    </div>
  );
}
