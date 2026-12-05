import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { type SyncState, useSyncState } from './use-sync-state';

const MESSAGES: Readonly<Record<SyncState, string | null>> = {
  syncing: 'Synchronizujem...',
  offline: 'Offline - zobrazujem uloženú poštu',
  idle: null,
};

export function SyncStatus() {
  const state = useSyncState();
  const message = MESSAGES[state];
  useEffect(() => {
    if (state !== 'offline' || message === null) {
      return;
    }
    AccessibilityInfo.announceForAccessibility(message);
  }, [state, message]);
  if (message === null) {
    return null;
  }
  return (
    <Text accessibilityLiveRegion="polite" style={styles.status}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  status: {
    ...typography.caption,
    color: palette.fg3,
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
});
