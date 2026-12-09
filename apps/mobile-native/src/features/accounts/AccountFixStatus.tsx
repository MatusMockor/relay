import { StyleSheet, Text } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';

export const SIGNING_IN = 'Prihlasujem cez Google...';

export interface LoginFixStatus {
  readonly busy: boolean;
  readonly problem: string | null;
}

export function AccountFixStatus({ busy, problem }: LoginFixStatus) {
  if (busy) {
    return <Text style={styles.busy}>{SIGNING_IN}</Text>;
  }
  if (problem === null) {
    return null;
  }
  return (
    <Text accessibilityLiveRegion="polite" testID="account-fix-problem" style={styles.problem}>
      {problem}
    </Text>
  );
}

const styles = StyleSheet.create({
  busy: { ...typography.caption, paddingBottom: 12, color: palette.fg3 },
  problem: { ...typography.caption, paddingBottom: 12, color: palette.bad },
});
