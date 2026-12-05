import { useAccounts, useClient } from '@relay/client/react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MailAccount } from '@relay/shared';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { RootStackParamList } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Button } from '../../ui/Button';
import { Screen } from '../../ui/Screen';
import { TextField } from '../../ui/TextField';
import { ConnectionProblems } from './ConnectionProblems';
import { useFixPassword } from './use-fix-password';

function FixPasswordForm({ account }: { readonly account: MailAccount }) {
  const form = useFixPassword(useClient(), account);
  const submit = () => {
    void form.submit();
  };
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
    >
      <View style={styles.content}>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={styles.title}>
            Opraviť heslo
          </Text>
          <Text style={styles.lead}>
            Server odmietol uložené heslo pre {account.email}. Zadaj nové heslo, pred uložením
            overíme prihlásenie.
          </Text>
        </View>
        <TextField
          label="Nové heslo"
          testID="field-new-password"
          value={form.password}
          onChangeText={form.change}
          placeholder="Heslo alebo heslo aplikácie"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
          error={form.fieldError}
        />
        <ConnectionProblems messages={form.problems} />
        <Button
          label={form.busy ? 'Overujem pripojenie...' : 'Uložiť heslo'}
          accessibilityLabel="Uložiť heslo"
          busy={form.busy}
          onPress={submit}
        />
      </View>
    </ScrollView>
  );
}

export function FixPasswordScreen({
  navigation,
  route,
}: NativeStackScreenProps<RootStackParamList, 'FixPassword'>) {
  const accounts = useAccounts().data;
  const account = accounts?.find((found) => found.id === route.params.accountId);
  const removed = accounts !== undefined && account === undefined;
  useEffect(() => {
    if (!removed || !navigation.canGoBack()) {
      return;
    }
    navigation.goBack();
  }, [removed, navigation]);
  return (
    <Screen edges={['right', 'bottom', 'left']}>
      {account === undefined ? null : <FixPasswordForm account={account} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 22 },
  heading: { gap: 8 },
  title: { ...typography.title, color: palette.fg },
  lead: { ...typography.body, color: palette.fg2 },
});
