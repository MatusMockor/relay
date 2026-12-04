import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { type Edge, SafeAreaView } from 'react-native-safe-area-context';
import { palette } from '../theme/palette';

export interface ScreenProps {
  readonly children: ReactNode;
  readonly edges?: readonly Edge[];
}

const ALL_EDGES: readonly Edge[] = ['top', 'right', 'bottom', 'left'];

export function Screen({ children, edges = ALL_EDGES }: ScreenProps) {
  return (
    <SafeAreaView edges={edges} style={styles.screen}>
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.bg },
});
