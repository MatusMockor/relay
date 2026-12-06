import type { SearchResult } from '@relay/client';
import type { ServerSearchState } from '@relay/client/react';
import type { ThreadId } from '@relay/shared';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Button } from '../../ui/Button';
import { useAnnouncement } from '../../ui/use-announcement';
import { ThreadRow } from '../inbox/ThreadRow';
import { useRowAccounts } from '../inbox/use-row-accounts';
import { useWallClock } from '../inbox/use-wall-clock';
import { isServerSectionShown, serverNoteOf, serverOutcomeOf } from './server-outcome';

const SERVER_TITLE = 'Staršia pošta na serveri';
const SERVER_PENDING = 'Hľadám na serveri...';
const SERVER_FAILED = 'Hľadanie na serveri zlyhalo.';

export interface ServerResultsProps {
  readonly state: ServerSearchState;
  readonly results: readonly SearchResult[];
  readonly onOpen: (threadId: ThreadId) => void;
  readonly onRetry: () => void;
}

function Announced({ text }: { readonly text: string }) {
  useAnnouncement(text);
  return (
    <Text accessibilityLiveRegion="polite" style={styles.message}>
      {text}
    </Text>
  );
}

function Section({ children }: { readonly children: ReactNode }) {
  return (
    <View testID="server-results" style={styles.section}>
      <Text accessibilityRole="header" style={styles.title}>
        {SERVER_TITLE}
      </Text>
      {children}
    </View>
  );
}

function ServerRows({ results, onOpen }: Pick<ServerResultsProps, 'results' | 'onOpen'>) {
  const now = useWallClock();
  const accountOf = useRowAccounts();
  return results.map(({ key, thread }) => (
    <ThreadRow key={key} thread={thread} now={now} account={accountOf(thread)} onOpen={onOpen} />
  ));
}

export function ServerResults({ state, results, onOpen, onRetry }: ServerResultsProps) {
  useAnnouncement(serverOutcomeOf(state, results));
  if (!isServerSectionShown(state, results)) {
    return null;
  }
  if (state.status === 'pending') {
    return (
      <Section>
        <View style={styles.status}>
          <ActivityIndicator color={palette.fg2} />
          <Announced text={SERVER_PENDING} />
        </View>
      </Section>
    );
  }
  if (state.status === 'failed') {
    return (
      <Section>
        <View style={styles.status}>
          <Announced text={SERVER_FAILED} />
          <Button label="Skúsiť znova" variant="quiet" onPress={onRetry} />
        </View>
      </Section>
    );
  }
  const note = serverNoteOf(state);
  return (
    <Section>
      <ServerRows results={results} onOpen={onOpen} />
      {note === undefined ? null : <Text style={styles.note}>{note}</Text>}
    </Section>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 16, paddingBottom: 24 },
  title: {
    ...typography.label,
    color: palette.fg2,
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  status: { alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 20 },
  message: { ...typography.body, color: palette.fg2, textAlign: 'center' },
  note: { ...typography.caption, color: palette.fg2, paddingHorizontal: 20, paddingTop: 12 },
});
