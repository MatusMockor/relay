import type { AgentWorkDetail } from '@relay/shared';
import { useMemo, useState } from 'react';
import { FeedFrame } from '../../messenger/list/FeedFrame';
import { useFeedFocus } from '../../messenger/list/use-feed-focus';
import {
  type LastFeedMessage,
  useFeedVirtualizer,
} from '../../messenger/list/use-feed-virtualizer';
import { useOlderMessages } from '../../messenger/list/use-older-messages';
import { useToday } from '../../messenger/state/use-today';
import type { WorkState } from '../live/work-state';
import { readingPlaceOf } from '../live/work-store';
import { useOpenedWork } from '../work-context';
import { FeedRows, type WorkRow } from './feed-rows';
import { useFeedTravel } from './use-feed-travel';
import { useItemToggles } from './use-item-toggles';
import { WorkItem } from './WorkItem';

const DAY_ESTIMATE = 36;
const ITEM_ESTIMATE = 88;
const GROUPED_ESTIMATE = 48;

const estimateOf = (row: WorkRow | undefined): number => {
  if (row?.kind !== 'item') {
    return DAY_ESTIMATE;
  }
  return row.grouped ? GROUPED_ESTIMATE : ITEM_ESTIMATE;
};

const lastOf = ({ entries }: AgentWorkDetail): LastFeedMessage | null => {
  const last = entries.at(-1);
  return last === undefined
    ? null
    : { id: last.id, isOwn: last.kind === 'message' && last.author.kind === 'me' };
};

export interface WorkFeedProps {
  readonly detail: AgentWorkDetail;
  readonly earlier: WorkState['earlier'];
  readonly fresh: WorkState['fresh'];
}

export function WorkFeed({ detail, earlier, fresh }: WorkFeedProps) {
  const { work, watcher } = useOpenedWork();
  const [opensAt] = useState(() => readingPlaceOf(work));
  const now = useToday();
  const [feedRows] = useState(() => new FeedRows());
  const rows = useMemo(() => feedRows.of(detail, now), [detail, feedRows, now]);
  const keys = useMemo(
    () => rows.filter(({ kind }) => kind === 'item').map(({ key }) => key),
    [rows],
  );
  const [active, setActive] = useState<string | null>(null);
  const toggles = useItemToggles(opensAt?.open);
  const feed = useFeedVirtualizer({
    rows,
    estimate: estimateOf,
    pinned: [active],
    opensOnTarget: opensAt !== null,
    last: lastOf(detail),
  });
  const { scrollRef, virtualizer } = feed;
  const focus = useFeedFocus({
    keys,
    active,
    setActive,
    container: scrollRef,
    reveal: (key) => {
      virtualizer.scrollToIndex(
        rows.findIndex((row) => row.key === key),
        { align: 'auto' },
      );
    },
  });
  const back = useFeedTravel({
    sourceKey: detail.sourceKey,
    rows,
    feed,
    toggles,
    opensAt,
    fresh,
    focus: focus.focus,
  });
  const older = {
    hasMore: detail.hasEarlier && fresh,
    loading: earlier === 'loading',
    failed: earlier === 'failed',
    load: watcher.loadEarlier,
  };
  useOlderMessages(older, virtualizer.range?.startIndex ?? -1);
  return (
    <FeedFrame
      label={detail.title}
      feed={feed}
      older={older}
      back={back}
      renderRow={(index) => {
        const row = rows[index];
        if (row === undefined) {
          return null;
        }
        return row.kind === 'day' ? (
          <div className="cm-line" role="separator" aria-label={row.label}>
            <span>{row.label}</span>
          </div>
        ) : (
          <WorkItem
            row={row}
            active={focus.tabStop === row.key}
            now={now}
            toggles={toggles}
            onActivate={setActive}
            onItemKey={focus.onKey}
          />
        );
      }}
    />
  );
}
