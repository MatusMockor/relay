import { presetFor } from '@relay/client/accounts';
import { StyleSheet, View } from 'react-native';
import { GoogleSignInButton, GoogleSignInProblem } from './GoogleSignInButton';
import type { GoogleSignInState } from './use-google-sign-in';

export interface GmailSignInHintProps {
  readonly email: string;
  readonly google: GoogleSignInState;
}

export function GmailSignInHint({ email, google }: GmailSignInHintProps) {
  if (presetFor(email)?.preset.id !== 'gmail') {
    return null;
  }
  return (
    <View style={styles.hint}>
      <GoogleSignInButton google={google} variant="quiet" loginHint={email} />
      <GoogleSignInProblem problem={google.problem} />
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { gap: 10 },
});
