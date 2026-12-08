import { type AccountFormValues, presetFor } from '@relay/client/accounts';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { TextField } from '../../ui/TextField';
import { type FieldRefs, focusField } from './field-refs';

type AccountField = 'email' | 'password' | 'senderName';

export interface AccountFieldsProps {
  readonly values: AccountFormValues;
  readonly onChange: (field: AccountField, text: string) => void;
  readonly errorOf: (field: AccountField) => string | null;
  readonly onSubmit: () => void;
  readonly refs: FieldRefs;
  readonly belowNote?: ReactNode;
}

export function AccountFields({
  values,
  onChange,
  errorOf,
  onSubmit,
  refs,
  belowNote,
}: AccountFieldsProps) {
  const note = presetFor(values.email)?.note;
  return (
    <View style={styles.fields}>
      <TextField
        ref={refs.email}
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
        onSubmitEditing={focusField(refs, 'password')}
        error={errorOf('email')}
      />
      <TextField
        ref={refs.password}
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
        onSubmitEditing={focusField(refs, 'senderName')}
        error={errorOf('password')}
      />
      {note === undefined ? null : <Text style={styles.note}>{note}</Text>}
      {belowNote}
      <TextField
        ref={refs.senderName}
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
