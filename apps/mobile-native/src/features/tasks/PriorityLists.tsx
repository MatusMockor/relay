import { groupByPriorityOf, plural } from '@relay/client';
import type { ListPaging } from '@relay/client/react';
import { activeTaskPriority, type ThreadSummary } from '@relay/shared';
import type { ReactElement } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { ListFooter } from '../inbox/ListFooter';
import { ListState } from '../inbox/ListState';

export interface PriorityListsProps {
  readonly threads: readonly ThreadSummary[];
  readonly paging: ListPaging;
  readonly renderRow: (thread: ThreadSummary) => ReactElement;
}

interface PrioritySection {
  readonly key: string;
  readonly label: string;
  readonly data: readonly ThreadSummary[];
}

const threadCount = (count: number): string =>
  `${String(count)} ${plural(count, 'konverzácia', 'konverzácie', 'konverzácií')}`;

const INITIAL_ITEMS = 24;

const keyOf = (thread: ThreadSummary): string => thread.id;

function SectionHeader({ label, count }: { readonly label: string; readonly count: number }) {
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${label}, ${threadCount(count)}`}
      style={styles.header}
    >
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.count}>{String(count)}</Text>
    </View>
  );
}

function EmptyTasks({ paging }: { readonly paging: ListPaging }) {
  if (!paging.hasMore) {
    return <ListState kind="empty" message="Žiadne úlohy." />;
  }
  if (paging.failed) {
    return null;
  }
  return <ListState kind="loading" message="Načítavam úlohy..." />;
}

export function PriorityLists({ threads, paging, renderRow }: PriorityListsProps) {
  const sections: PrioritySection[] = groupByPriorityOf(threads, activeTaskPriority).map(
    ({ priority, label, items }) => ({ key: priority, label, data: items }),
  );
  return (
    <SectionList
      testID="thread-list"
      accessibilityLabel="Úlohy"
      sections={sections}
      keyExtractor={keyOf}
      initialNumToRender={INITIAL_ITEMS}
      renderItem={({ item }) => renderRow(item)}
      renderSectionHeader={({ section }) => (
        <SectionHeader label={section.label} count={section.data.length} />
      )}
      contentContainerStyle={sections.length === 0 ? styles.emptyContent : null}
      ListEmptyComponent={<EmptyTasks paging={paging} />}
      ListFooterComponent={<ListFooter paging={paging} />}
      onEndReached={paging.loadMore}
      onEndReachedThreshold={0.5}
    />
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 20,
    backgroundColor: palette.bg,
  },
  label: { ...typography.label, color: palette.fg2 },
  count: { ...typography.caption, color: palette.muted, fontVariant: ['tabular-nums'] },
  emptyContent: { flexGrow: 1 },
});
