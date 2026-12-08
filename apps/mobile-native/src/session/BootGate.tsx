import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  type BackgroundRefreshSchedule,
  scheduleBackgroundRefresh,
} from '../background/schedule-background-refresh';
import { palette } from '../theme/palette';
import { typography } from '../theme/typography';
import { useRelayFonts } from '../theme/use-fonts';
import { readyWithin } from './ready-within';
import type { MobileSession } from './mobile-session';
import type { OwnedSession, SessionKind } from './session-owner';

export type ReadySession = Pick<MobileSession, 'client' | 'services'>;

export const BOOT_TIMEOUT_MS = 20_000;

type BootState =
  | { readonly kind: 'booting' }
  | { readonly kind: 'ready'; readonly session: ReadySession }
  | { readonly kind: 'failed' };

export interface BootGateProps {
  readonly owner: OwnedSession;
  readonly bootTimeoutMs?: number;
  readonly refresh?: BackgroundRefreshSchedule;
  readonly children: (session: ReadySession) => ReactNode;
}

const kindNow = (): SessionKind =>
  AppState.currentState === 'active' ? 'foreground' : 'background';

const acquireSafely = async (owner: OwnedSession): Promise<MobileSession | null> => {
  try {
    return await owner.acquire(kindNow());
  } catch (error) {
    console.log(`[relay-core:error] Failed to compose the core: ${String(error)}`);
    return null;
  }
};

const bootSession = async (
  owner: OwnedSession,
  timeoutMs: number,
): Promise<MobileSession | null> => {
  const session = await acquireSafely(owner);
  if (session === null) {
    return null;
  }
  return readyWithin(session.connection.ready, timeoutMs).then(
    () => session,
    () => null,
  );
};

export function BootGate({
  owner,
  bootTimeoutMs = BOOT_TIMEOUT_MS,
  refresh,
  children,
}: BootGateProps) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<BootState>({ kind: 'booting' });
  const fontsReady = useRelayFonts();
  const refreshRef = useRef(refresh);

  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    let active = true;
    void bootSession(owner, bootTimeoutMs).then((current) => {
      if (!active) {
        return;
      }
      if (current === null) {
        setState({ kind: 'failed' });
        return;
      }
      setState({ kind: 'ready', session: { client: current.client, services: current.services } });
      const schedule = refreshRef.current;
      if (schedule !== undefined) {
        void scheduleBackgroundRefresh(schedule);
      }
    });
    return () => {
      active = false;
    };
  }, [attempt, owner, bootTimeoutMs]);

  const retry = useCallback(() => {
    setState({ kind: 'booting' });
    const acquireAgain = (): void => {
      setAttempt((value) => value + 1);
    };
    void owner.releaseForRetry().then(acquireAgain, acquireAgain);
  }, [owner]);

  if (state.kind === 'ready') {
    return <>{children(state.session)}</>;
  }
  if (state.kind === 'failed' && fontsReady) {
    return (
      <View style={styles.screen}>
        <Text style={styles.title}>Aplikáciu sa nepodarilo spustiť</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Skúsiť znova"
          onPress={retry}
          style={styles.button}
        >
          <Text style={styles.buttonLabel}>Skúsiť znova</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={styles.screen}>
      <ActivityIndicator color={palette.fg} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
    backgroundColor: palette.bg,
  },
  title: { ...typography.body, color: palette.fg, textAlign: 'center' },
  button: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: palette.accent,
  },
  buttonLabel: { ...typography.label, color: palette.accentInk },
});
