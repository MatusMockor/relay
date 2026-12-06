import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppServices } from '../../app/app-services';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import type { JournaledSend } from './journaled-send';
import { openJournalEntry } from './reopen-in-composer';
import { OPEN_LABEL, UNSENT_TITLE } from './send-texts';
import { useUnsentMails } from './use-unsent-mails';

function UnsentRow({ entry }: { readonly entry: JournaledSend }) {
  const { sends } = useAppServices();
  return (
    <View style={styles.row}>
      <View style={styles.marker} />
      <View style={styles.text}>
        <Text style={styles.title}>{UNSENT_TITLE}</Text>
        <Text style={styles.subject} numberOfLines={1}>
          {entry.subject}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${UNSENT_TITLE}, ${entry.subject}, ${OPEN_LABEL}`}
        onPress={() => {
          void openJournalEntry(sends, entry);
        }}
        style={({ pressed }) => [styles.action, pressed ? styles.pressed : null]}
      >
        <Text style={styles.actionLabel}>{OPEN_LABEL}</Text>
      </Pressable>
    </View>
  );
}

export function UnsentMails() {
  const entries = useUnsentMails();
  if (entries.length === 0) {
    return null;
  }
  return (
    <View style={styles.list}>
      {entries.map((entry) => (
        <UnsentRow key={entry.id} entry={entry} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: `${palette.bad}59`,
    backgroundColor: `${palette.bad}14`,
  },
  marker: { alignSelf: 'stretch', width: 3, borderRadius: 2, backgroundColor: palette.bad },
  text: { flex: 1, gap: 2 },
  title: { ...typography.label, color: palette.fg },
  subject: { ...typography.caption, color: palette.muted },
  action: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: palette.raised,
  },
  actionLabel: { ...typography.label, color: palette.fg },
  pressed: { opacity: 0.7 },
});
