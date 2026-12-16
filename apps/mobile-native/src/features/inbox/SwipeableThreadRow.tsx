import type { SwipeResult } from '@relay/client/mobile';
import { useNavigation } from '@react-navigation/native';
import type { ThreadId, ThreadSummary } from '@relay/shared';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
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
  readonly onPrefetch?: (threadId: ThreadId) => void;
}

function SwipeableThreadRowCard({
  thread,
  now,
  account = null,
  onOpen,
  onPrefetch,
}: SwipeableThreadRowProps) {
  const navigation = useNavigation<MainTabNavigation>();
  const { done } = useAppMailActions();
  const doneRef = useRef(done);
  doneRef.current = done;
  const [reminding, setReminding] = useState(false);
  const act = useCallback(
    (result: SwipeResult): void => {
      if (result === 'done') {
        doneRef.current(thread);
        return;
      }
      setReminding(true);
      navigation.navigate('Reminder', { threadId: thread.id, from: 'list' });
    },
    [navigation, thread],
  );
  const { gesture, style, offset, reset, snapZero } = useRowSwipe(
    act,
    `swipe-${thread.id}`,
    thread.id,
  );
  const recycledId = useRef(thread.id);
  useEffect(() => {
    if (recycledId.current === thread.id) {
      return;
    }
    recycledId.current = thread.id;
    setReminding(false);
    snapZero();
  }, [thread.id, snapZero]);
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
            onPrefetch={onPrefetch}
            onSwipeAction={act}
          />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

export const SwipeableThreadRow = memo(SwipeableThreadRowCard);

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  front: { backgroundColor: palette.bg },
});
