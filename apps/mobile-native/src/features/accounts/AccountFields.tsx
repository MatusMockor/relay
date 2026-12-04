import { type AccountFormValues, presetFor } from '@relay/client/accounts';
import { useRef } from 'react';
import { StyleSheet, Text, type TextInputInstance, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { TextField } from '../../ui/TextField';

type AccountField = 'email' | 'password' | 'senderName';

export interface AccountFieldsProps {
  readonly values: AccountFormValues;
  readonly onChange: (field: AccountField, text: string) => void;
  readonly errorOf: (field: AccountField) => string | null;
  readonly onSubmit: () => void;
}

export function AccountFields({ values, onChange, errorOf, onSubmit }: AccountFieldsProps) {
  const password = useRef<TextInputInstance>(null);
  const senderName = useRef<TextInputInstance>(null);
  const note = presetFor(values.email)?.note;
  return (
    <View style={styles.fields}>
      <TextField
        label="E-mail"
        testID="field-email"
        value={values.email}
        onChangeText={(text) => {
          onChange('email', text);
        }}
        placeholder="meno@firma.sk"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => password.current?.focus()}
        error={errorOf('email')}
      />
      <TextField
        ref={password}
        label="Heslo"
        testID="field-password"
        value={values.password}
        onChangeText={(text) => {
          onChange('password', text);
        }}
        placeholder="Heslo alebo heslo aplikácie"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => senderName.current?.focus()}
        error={errorOf('password')}
      />
      {note === undefined ? null : <Text style={styles.note}>{note}</Text>}
      <TextField
        ref={senderName}
        label="Meno odosielateľa"
        testID="field-senderName"
        value={values.senderName}
        onChangeText={(text) => {
          onChange('senderName', text);
        }}
        placeholder="Meno a priezvisko"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="go"
        onSubmitEditing={onSubmit}
        hint="Uvidia ho príjemcovia v poli Od."
        error={errorOf('senderName')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 18 },
  note: { ...typography.caption, color: palette.fg3, marginTop: -8 },
});
