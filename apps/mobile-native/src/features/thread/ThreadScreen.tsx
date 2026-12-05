import { describeError, isNotFound } from '@relay/client';
import { useMarkRead, useThreadLoad } from '@relay/client/react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import type { RootStackParamList } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Screen } from '../../ui/Screen';
import { BodyNotice } from './BodyNotice';
import { ThreadContent } from './ThreadContent';
import { ThreadHeader } from './ThreadHeader';
import { useRefreshOfflinePages } from './use-refresh-offline-pages';

export type ThreadScreenProps = NativeStackScreenProps<RootStackParamList, 'Thread'>;

export function ThreadScreen({ route, navigation }: ThreadScreenProps) {
  const { threadId } = route.params;
  const { data, error, isFetching, refetch } = useThreadLoad(threadId);
  const detail = isNotFound(error) ? null : (data ?? null);
  const [problem, setProblem] = useState<string | null>(null);
  const showError = useCallback((message: string) => {
    setProblem(message);
    AccessibilityInfo.announceForAccessibility(message);
  }, []);
  useMarkRead(threadId, isFetching ? null : (detail?.thread ?? null), showError);
  useRefreshOfflinePages();
  const failed = error !== null && !isFetching;
  return (
    <Screen edges={['top', 'right', 'left']}>
      <ThreadHeader
        onBack={() => {
          navigation.goBack();
        }}
      />
      {problem === null ? null : <Text style={styles.problem}>{problem}</Text>}
      {detail === null ? (
        <View style={styles.state}>
          <BodyNotice
            text={failed ? describeError(error) : 'Načítavam konverzáciu...'}
            busy={!failed}
            onRetry={failed ? () => void refetch() : undefined}
          />
        </View>
      ) : (
        <ThreadContent detail={detail} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  problem: { ...typography.caption, color: palette.bad, paddingHorizontal: 20, paddingBottom: 8 },
  state: { paddingHorizontal: 20, paddingTop: 12 },
});
