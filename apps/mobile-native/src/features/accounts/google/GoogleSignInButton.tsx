import { StyleSheet, Text } from 'react-native';
import { palette } from '../../../theme/palette';
import { typography } from '../../../theme/typography';
import { Button } from '../../../ui/Button';
import type { GoogleSignInState } from './use-google-sign-in';

const GOOGLE_SIGN_IN = 'Prihlásiť sa cez Google';

export interface GoogleSignInButtonProps {
  readonly google: GoogleSignInState;
  readonly variant?: 'primary' | 'quiet';
  readonly loginHint?: string;
}

export function GoogleSignInButton({ google, variant, loginHint }: GoogleSignInButtonProps) {
  return (
    <Button
      label={google.busy ? 'Prihlasujem cez Google...' : GOOGLE_SIGN_IN}
      accessibilityLabel={GOOGLE_SIGN_IN}
      variant={variant}
      busy={google.busy}
      onPress={() => {
        google.start(loginHint);
      }}
    />
  );
}

export function GoogleSignInProblem({ problem }: { readonly problem: string | null }) {
  if (problem === null) {
    return null;
  }
  return (
    <Text accessibilityLiveRegion="polite" style={styles.problem}>
      {problem}
    </Text>
  );
}

const styles = StyleSheet.create({
  problem: { ...typography.caption, color: palette.bad },
});
