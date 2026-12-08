import type {
  AccountFormValues,
  ConnectionSecurity,
  ServerField,
  ServerSecurity,
} from '@relay/client/accounts';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { TextField } from '../../ui/TextField';
import { type FieldRefs, focusField } from './field-refs';
import type { Protocol } from './guessed-security';
import { SecurityChoice } from './SecurityChoice';

export interface ProtocolFieldsProps {
  readonly protocol: Protocol;
  readonly values: AccountFormValues;
  readonly security: ServerSecurity;
  readonly refs: FieldRefs;
  readonly onChange: (field: ServerField, text: string) => void;
  readonly onSecurityChange: (protocol: Protocol, next: ConnectionSecurity) => void;
  readonly errorOf: (field: ServerField) => string | null;
}

interface ProtocolCopy {
  readonly name: 'IMAP' | 'SMTP';
  readonly title: string;
  readonly placeholder: string;
  readonly host: ServerField;
  readonly port: ServerField;
}

const COPY: Readonly<Record<Protocol, ProtocolCopy>> = {
  imap: {
    name: 'IMAP',
    title: 'Prijímanie (IMAP)',
    placeholder: 'imap.firma.sk',
    host: 'imapHost',
    port: 'imapPort',
  },
  smtp: {
    name: 'SMTP',
    title: 'Odosielanie (SMTP)',
    placeholder: 'smtp.firma.sk',
    host: 'smtpHost',
    port: 'smtpPort',
  },
};

export function ProtocolFields(props: ProtocolFieldsProps) {
  const { protocol, values, refs, onChange, errorOf } = props;
  const { name, title, placeholder, host, port } = COPY[protocol];
  const last = protocol === 'smtp';
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <View style={styles.row}>
        <View style={styles.host}>
          <TextField
            ref={refs[host]}
            label="Server"
            accessibilityLabel={`${name} server`}
            testID={`field-${host}`}
            value={values[host]}
            onChangeText={(text) => {
              onChange(host, text);
            }}
            placeholder={placeholder}
            autoCapitalize="none"
            keyboardType="url"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={focusField(refs, port)}
            error={errorOf(host)}
          />
        </View>
        <View style={styles.port}>
          <TextField
            ref={refs[port]}
            label="Port"
            accessibilityLabel={`Port ${name}`}
            testID={`field-${port}`}
            value={values[port]}
            onChangeText={(text) => {
              onChange(port, text);
            }}
            keyboardType="numbers-and-punctuation"
            returnKeyType={last ? 'done' : 'next'}
            submitBehavior={last ? 'blurAndSubmit' : 'submit'}
            onSubmitEditing={last ? undefined : focusField(refs, 'smtpHost')}
            error={errorOf(port)}
          />
        </View>
      </View>
      <SecurityChoice
        protocol={name}
        value={props.security[protocol]}
        onChange={(next) => {
          props.onSecurityChange(protocol, next);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 12 },
  title: { ...typography.caption, fontFamily: typography.label.fontFamily, color: palette.fg2 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  host: { flex: 1 },
  port: { width: 96 },
});
