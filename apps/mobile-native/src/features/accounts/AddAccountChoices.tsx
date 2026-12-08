import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import type { AddAccountOrigin, RootNavigation } from '../../navigation/routes';
import { Button } from '../../ui/Button';
import { GoogleSignInButton, GoogleSignInProblem } from './google/GoogleSignInButton';
import type { GoogleSignInState } from './google/use-google-sign-in';

export interface AddAccountChoicesProps {
  readonly origin: AddAccountOrigin;
  readonly google: GoogleSignInState;
}

export function AddAccountChoices({ origin, google }: AddAccountChoicesProps) {
  const navigation = useNavigation<RootNavigation>();
  return (
    <View style={styles.choices}>
      <GoogleSignInButton google={google} />
      <Button
        label="Pridať IMAP účet"
        variant="quiet"
        disabled={google.busy}
        onPress={() => {
          navigation.navigate('AddAccount', { origin });
        }}
      />
      <GoogleSignInProblem problem={google.problem} />
    </View>
  );
}

const styles = StyleSheet.create({
  choices: { gap: 12 },
});
