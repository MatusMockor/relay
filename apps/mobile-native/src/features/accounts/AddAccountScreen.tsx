import type { AccountFormValues } from '@relay/client/accounts';
import { useClient } from '@relay/client/react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useRef } from 'react';
import {
  type HostInstance,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { RootStackParamList } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Button } from '../../ui/Button';
import { Screen } from '../../ui/Screen';
import { AccountFields } from './AccountFields';
import { ConnectionProblems } from './ConnectionProblems';
import { useFieldRefs } from './field-refs';
import { GmailSignInHint } from './google/GmailSignInHint';
import { useGoogleSignIn } from './google/use-google-sign-in';
import { ServerFields } from './ServerFields';
import { useRegistrationGate } from './registration-gate';
import { useAddAccount } from './use-add-account';
import { useRevealFieldError } from './use-reveal-field-error';

export function AddAccountScreen({
  route,
}: NativeStackScreenProps<RootStackParamList, 'AddAccount'>) {
  const origin = route.params?.origin;
  const gate = useRegistrationGate();
  const form = useAddAccount(useClient(), origin, gate);
  const google = useGoogleSignIn(origin ?? 'welcome', gate);
  const refs = useFieldRefs();
  const scroll = useRef<ScrollViewInstance>(null);
  const content = useRef<HostInstance>(null);
  useRevealFieldError(form.fieldError, { refs, scroll, content });
  const errorOf = (field: keyof AccountFormValues): string | null =>
    form.fieldError?.field === field ? form.fieldError.message : null;
  const submit = () => {
    void form.submit();
  };
  return (
    <Screen edges={['right', 'bottom', 'left']}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        <View ref={content} style={styles.content}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>
              Pridať IMAP účet
            </Text>
            <Text style={styles.lead}>
              Pred uložením overíme prihlásenie na prijímanie aj odosielanie pošty.
            </Text>
          </View>
          <AccountFields
            values={form.values}
            refs={refs}
            onChange={form.change}
            errorOf={errorOf}
            onSubmit={submit}
            belowNote={
              <GmailSignInHint email={form.values.email} google={google} disabled={form.busy} />
            }
          />
          <ServerFields
            values={form.values}
            security={form.security}
            refs={refs}
            open={form.serversOpen}
            onToggle={form.toggleServers}
            onChange={form.change}
            onSecurityChange={form.chooseSecurity}
            errorOf={errorOf}
          />
          <ConnectionProblems messages={form.problems} />
          <Button
            label={form.busy ? 'Overujem pripojenie...' : 'Pokračovať'}
            accessibilityLabel="Pokračovať"
            testID="add-account-submit"
            busy={form.busy}
            disabled={google.busy}
            onPress={submit}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 22 },
  heading: { gap: 8 },
  title: { ...typography.title, color: palette.fg },
  lead: { ...typography.body, color: palette.fg2 },
});
