import { describeError } from '@relay/client';
import { useMarkRead } from '@relay/client/react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { DEFAULT_THREAD_ORIGIN, type RootStackParamList } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Screen } from '../../ui/Screen';
import { THREAD_REMOVED } from '../accounts/removal-texts';
import { BodyNotice } from './BodyNotice';
import { ThreadActionBar } from './ThreadActionBar';
import { ThreadContent } from './ThreadContent';
import { ThreadHeader } from './ThreadHeader';
import { useRefreshOfflinePages } from './use-refresh-offline-pages';
import { useThreadBarActions } from './use-thread-bar-actions';
import { useVisibleThread } from './use-visible-thread';

export type ThreadScreenProps = NativeStackScreenProps<RootStackParamList, 'Thread'>;

const noticeOf = (removed: boolean, failed: boolean, error: unknown): string => {
  if (removed) {
    return THREAD_REMOVED;
  }
  return failed ? describeError(error) : 'Načítavam konverzáciu...';
};

export function ThreadScreen({ route, navigation }: ThreadScreenProps) {
  const { threadId, origin = DEFAULT_THREAD_ORIGIN } = route.params;
  const { detail, removed, error, isFetching, refetch } = useVisibleThread(threadId);
  const [problem, setProblem] = useState<string | null>(null);
  const showError = useCallback((message: string) => {
    setProblem(message);
    AccessibilityInfo.announceForAccessibility(message);
  }, []);
  useMarkRead(threadId, isFetching ? null : (detail?.thread ?? null), showError);
  useRefreshOfflinePages();
  const failed = error !== null && !isFetching;
  const notice = noticeOf(removed, failed, error);
  const withBar = useThreadBarActions(detail, origin).length > 0;
  return (
    <Screen edges={['top', 'right', 'left']}>
      <ThreadHeader
        onBack={() => {
          navigation.goBack();
        }}
        onAddTask={
          detail === null
            ? undefined
            : () => {
                navigation.navigate('AddTask', { threadId });
              }
        }
      />
      {problem === null ? null : <Text style={styles.problem}>{problem}</Text>}
      {detail === null ? (
        <View style={styles.state}>
          <BodyNotice
            text={notice}
            busy={!removed && !failed}
            onRetry={failed && !removed ? () => void refetch() : undefined}
          />
        </View>
      ) : (
        <>
          <ThreadContent detail={detail} aboveBar={withBar} />
          <ThreadActionBar detail={detail} origin={origin} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  problem: { ...typography.caption, color: palette.bad, paddingHorizontal: 20, paddingBottom: 8 },
  state: { paddingHorizontal: 20, paddingTop: 12 },
});
