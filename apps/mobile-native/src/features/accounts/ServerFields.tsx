import { type AccountFormValues, serverSummaryOf } from '@relay/client/accounts';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { ProtocolFields, type ProtocolFieldsProps } from './ProtocolFields';

export interface ServerFieldsProps extends Omit<ProtocolFieldsProps, 'protocol'> {
  readonly open: boolean;
  readonly onToggle: () => void;
}

const summaryText = (values: AccountFormValues): string => {
  const summary = serverSummaryOf(values);
  return summary === null
    ? 'Doplníme podľa e-mailovej adresy'
    : `${summary.source} · ${summary.endpoints}`;
};

export function ServerFields({ open, onToggle, ...fields }: ServerFieldsProps) {
  const summary = summaryText(fields.values);
  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Nastavenia servera"
        accessibilityHint={summary}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={styles.toggle}
      >
        <View style={styles.toggleText}>
          <Text style={styles.toggleTitle}>Nastavenia servera</Text>
          <Text style={styles.summary} numberOfLines={1}>
            {summary}
          </Text>
        </View>
        <Text style={[styles.chevron, open && styles.chevronOpen]}>›</Text>
      </Pressable>
      {open ? (
        <View style={styles.body}>
          <ProtocolFields protocol="imap" {...fields} />
          <ProtocolFields protocol="smtp" {...fields} />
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
});
