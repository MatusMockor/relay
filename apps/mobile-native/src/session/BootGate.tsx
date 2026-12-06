import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../theme/palette';
import { typography } from '../theme/typography';
import { useRelayFonts } from '../theme/use-fonts';
import { readyWithin } from './ready-within';
import type { MobileSession } from './mobile-session';

export type ReadySession = Pick<MobileSession, 'client' | 'services'>;

export const BOOT_TIMEOUT_MS = 20_000;

type BootState =
  | { readonly kind: 'booting' }
  | { readonly kind: 'ready'; readonly session: ReadySession }
  | { readonly kind: 'failed' };

export interface BootGateProps {
  readonly compose: () => MobileSession;
  readonly bootTimeoutMs?: number;
  readonly children: (session: ReadySession) => ReactNode;
}

const composeSafely = (compose: () => MobileSession): MobileSession | null => {
  try {
    return compose();
  } catch (error) {
    console.log(`[relay-core:error] Failed to compose the core: ${String(error)}`);
    return null;
  }
};

export function BootGate({ compose, bootTimeoutMs = BOOT_TIMEOUT_MS, children }: BootGateProps) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<BootState>({ kind: 'booting' });
  const session = useRef<MobileSession | null>(null);
  const fontsReady = useRelayFonts();

  useEffect(() => {
    const current = composeSafely(compose);
    session.current = current;
    let active = true;
    const settle = (next: BootState) => {
      if (active) {
        setState(next);
      }
    };
    if (current === null) {
      settle({ kind: 'failed' });
      return undefined;
    }
    readyWithin(current.connection.ready, bootTimeoutMs).then(
      () => {
        settle({ kind: 'ready', session: { client: current.client, services: current.services } });
      },
      () => {
        settle({ kind: 'failed' });
      },
    );
    return () => {
      active = false;
      void current.connection.shutdown();
    };
  }, [attempt, compose, bootTimeoutMs]);

  const retry = useCallback(() => {
    const previous = session.current;
    session.current = null;
    setState({ kind: 'booting' });
    void (previous?.connection.shutdown() ?? Promise.resolve()).then(() => {
      setAttempt((value) => value + 1);
    });
  }, []);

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
