import { hm } from '@relay/client';
import { cx, Icon, IconButton, Tabs } from '@relay/ui';
import { NewWorkButton } from '../agents/NewWorkButton';
import { FILTER_LABEL } from './next-labels';
import type { NextFilter } from './next-item';
import { selectNextFilter } from './next-list-store';

export interface NextTabsProps {
  readonly filter: NextFilter;
  readonly count: number;
  readonly updatedAt: number;
  readonly refreshing: boolean;
  readonly canStartWork: boolean;
  readonly onRefresh: () => void;
}

export const nextTabIds = (filter: NextFilter) => ({
  tab: `next-tab-${filter}`,
  panel: 'next-list',
});

export function NextTabs(props: NextTabsProps) {
  const { filter, count, updatedAt, refreshing, canStartWork, onRefresh } = props;
  const todo = count === 0 ? FILTER_LABEL.todo : `${FILTER_LABEL.todo} ${String(count)}`;
  return (
    <div className="nx-bar">
      <Tabs<NextFilter>
        className="nx-tabs"
        label="Čo zobraziť"
        items={[
          { key: 'all', label: FILTER_LABEL.all },
          { key: 'todo', label: todo },
        ]}
        active={filter}
        idsOf={nextTabIds}
        onSelect={selectNextFilter}
      />
      {canStartWork ? <NewWorkButton source={null} /> : null}
      {updatedAt === 0 ? null : (
        <span className="nx-updated">{`Aktualizované o ${hm(new Date(updatedAt))}`}</span>
      )}
      <IconButton
        label="Obnoviť"
        className={cx(refreshing && 'nx-spin')}
        disabled={refreshing}
        onClick={onRefresh}
      >
        <Icon name="refresh" />
      </IconButton>
    </div>
  );
}
