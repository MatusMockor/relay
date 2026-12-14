import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import type { AddAccountOrigin, RootNavigation } from '../../navigation/routes';
import { Button } from '../../ui/Button';
import { GoogleSignInButton, GoogleSignInProblem } from './google/GoogleSignInButton';
import { useGoogleSignIn } from './google/use-google-sign-in';

export interface AddAccountChoicesProps {
  readonly origin: AddAccountOrigin;
  readonly openForm?: 'push' | 'replace';
}

export function AddAccountChoices({ origin, openForm = 'push' }: AddAccountChoicesProps) {
  const navigation = useNavigation<RootNavigation>();
  const google = useGoogleSignIn(origin);
  const openImapForm = () => {
    if (openForm === 'replace') {
      navigation.replace('AddAccount', { origin });
      return;
    }
    navigation.navigate('AddAccount', { origin });
  };
  return (
    <View style={styles.choices}>
      <GoogleSignInButton google={google} />
      <Button
        label="Pridať IMAP účet"
        variant="quiet"
        disabled={google.busy}
        onPress={openImapForm}
      />
      <GoogleSignInProblem problem={google.problem} />
    </View>
  );
}

const styles = StyleSheet.create({
  choices: { gap: 12 },
});
