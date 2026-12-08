import { presetFor } from '@relay/client/accounts';
import { StyleSheet, View } from 'react-native';
import { GoogleSignInButton, GoogleSignInProblem } from './GoogleSignInButton';
import type { GoogleSignInState } from './use-google-sign-in';

export interface GmailSignInHintProps {
  readonly email: string;
  readonly google: GoogleSignInState;
  readonly disabled: boolean;
}

export function GmailSignInHint({ email, google, disabled }: GmailSignInHintProps) {
  if (presetFor(email)?.preset.id !== 'gmail') {
    return null;
  }
  return (
    <View style={styles.hint}>
      <GoogleSignInButton google={google} variant="quiet" loginHint={email} disabled={disabled} />
      <GoogleSignInProblem problem={google.problem} />
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { gap: 10 },
});
