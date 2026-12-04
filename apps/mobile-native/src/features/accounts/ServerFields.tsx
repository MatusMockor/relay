import {
  type AccountFormValues,
  type ConnectionSecurity,
  type ServerField,
  type ServerSecurity,
  serverSummaryOf,
} from '@relay/client/accounts';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { TextField } from '../../ui/TextField';
import { SecurityChoice } from './SecurityChoice';

export interface ServerFieldsProps {
  readonly values: AccountFormValues;
  readonly security: ServerSecurity;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly onChange: (field: ServerField, text: string) => void;
  readonly onSecurityChange: (next: ServerSecurity) => void;
  readonly errorOf: (field: ServerField) => string | null;
}

type Protocol = 'imap' | 'smtp';

const FIELDS: Record<Protocol, { readonly host: ServerField; readonly port: ServerField }> = {
  imap: { host: 'imapHost', port: 'imapPort' },
  smtp: { host: 'smtpHost', port: 'smtpPort' },
};

const COPY: Record<
  Protocol,
  { readonly name: 'IMAP' | 'SMTP'; readonly title: string; readonly placeholder: string }
> = {
  imap: { name: 'IMAP', title: 'Prijímanie (IMAP)', placeholder: 'imap.firma.sk' },
  smtp: { name: 'SMTP', title: 'Odosielanie (SMTP)', placeholder: 'smtp.firma.sk' },
};

const summaryText = (values: AccountFormValues): string => {
  const summary = serverSummaryOf(values);
  return summary === null
    ? 'Doplníme podľa e-mailovej adresy'
    : `${summary.source} · ${summary.endpoints}`;
};

function ProtocolFields({
  protocol,
  ...props
}: ServerFieldsProps & { readonly protocol: Protocol }) {
  const { host, port } = FIELDS[protocol];
  const { name, title, placeholder } = COPY[protocol];
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>{title}</Text>
      <View style={styles.row}>
        <View style={styles.host}>
          <TextField
            label="Server"
            accessibilityLabel={`${name} server`}
            testID={`field-${host}`}
            value={props.values[host]}
            onChangeText={(text) => {
              props.onChange(host, text);
            }}
            placeholder={placeholder}
            autoCapitalize="none"
            keyboardType="url"
            error={props.errorOf(host)}
          />
        </View>
        <View style={styles.port}>
          <TextField
            label="Port"
            accessibilityLabel={`Port ${name}`}
            testID={`field-${port}`}
            value={props.values[port]}
            onChangeText={(text) => {
              props.onChange(port, text);
            }}
            keyboardType="number-pad"
            error={props.errorOf(port)}
          />
        </View>
      </View>
      <SecurityChoice
        protocol={name}
        value={props.security[protocol]}
        onChange={(next: ConnectionSecurity) => {
          props.onSecurityChange({ ...props.security, [protocol]: next });
        }}
      />
    </View>
  );
}

export function ServerFields(props: ServerFieldsProps) {
  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Nastavenia servera"
        accessibilityHint={summaryText(props.values)}
        accessibilityState={{ expanded: props.open }}
        onPress={props.onToggle}
        style={styles.toggle}
      >
        <View style={styles.toggleText}>
          <Text style={styles.toggleTitle}>Nastavenia servera</Text>
          <Text style={styles.summary} numberOfLines={1}>
            {summaryText(props.values)}
          </Text>
        </View>
        <Text style={[styles.chevron, props.open && styles.chevronOpen]}>›</Text>
      </Pressable>
      {props.open ? (
        <View style={styles.body}>
          <ProtocolFields protocol="imap" {...props} />
          <ProtocolFields protocol="smtp" {...props} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.panel,
    overflow: 'hidden',
  },
  toggle: {
    minHeight: 56,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toggleText: { flex: 1, gap: 2, paddingVertical: 10 },
  toggleTitle: { ...typography.label, color: palette.fg },
  summary: { ...typography.caption, color: palette.muted },
  chevron: { ...typography.title, fontSize: 24, color: palette.fg3 },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  body: { paddingHorizontal: 16, paddingBottom: 18, gap: 22 },
  group: { gap: 12 },
  groupTitle: {
    ...typography.caption,
    fontFamily: typography.label.fontFamily,
    color: palette.fg2,
  },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  host: { flex: 1 },
  port: { width: 96 },
});
