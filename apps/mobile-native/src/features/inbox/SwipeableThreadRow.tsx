import type { SwipeResult } from '@relay/client/mobile';
import { useNavigation } from '@react-navigation/native';
import type { ThreadId, ThreadSummary } from '@relay/shared';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import type { MainTabNavigation } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { useAppMailActions } from '../actions/use-app-mail-actions';
import type { RowAccount } from './row-account';
import { SwipeBackdrop } from './SwipeBackdrop';
import { ThreadRow } from './ThreadRow';
import { useRowSwipe } from './use-row-swipe';

export interface SwipeableThreadRowProps {
  readonly thread: ThreadSummary;
  readonly now: Date;
  readonly account?: RowAccount | null;
  readonly onOpen?: (threadId: ThreadId) => void;
}

export function SwipeableThreadRow({
  thread,
  now,
  account = null,
  onOpen,
}: SwipeableThreadRowProps) {
  const navigation = useNavigation<MainTabNavigation>();
  const { done } = useAppMailActions();
  const [reminding, setReminding] = useState(false);
  const act = (result: SwipeResult): void => {
    if (result === 'done') {
      done(thread);
      return;
    }
    setReminding(true);
    navigation.navigate('Reminder', { threadId: thread.id, from: 'list' });
  };
  const { gesture, style, offset, reset } = useRowSwipe(act, `swipe-${thread.id}`);
  useEffect(() => {
    if (!reminding) {
      return undefined;
    }
    return navigation.addListener('focus', () => {
      setReminding(false);
      reset();
    });
  }, [reminding, navigation, reset]);
  return (
    <View style={styles.frame}>
      <SwipeBackdrop offset={offset} />
      <GestureDetector gesture={gesture}>
        <Animated.View testID={`swipe-row-${thread.id}`} style={[styles.front, style]}>
          <ThreadRow
            thread={thread}
            now={now}
            view="inbox"
            account={account}
            onOpen={onOpen}
            onSwipeAction={act}
          />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  front: { backgroundColor: palette.bg },
});
