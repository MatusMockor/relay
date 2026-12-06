import { StyleSheet, View } from 'react-native';
import { UnreadableRow, UnsentRow } from './UnsentMailRows';
import type { JournalView } from './use-journal-view';
import { useUnsentMails } from './use-unsent-mails';

interface UnsentMailsProps {
  readonly view: JournalView;
}

export function UnsentMails({ view }: UnsentMailsProps) {
  const { entries, unreadable } = useUnsentMails(view);
  if (entries.length === 0 && unreadable.length === 0) {
    return null;
  }
  return (
    <View style={styles.list}>
      {entries.map((entry) => (
        <UnsentRow key={entry.id} entry={entry} />
      ))}
      {unreadable.map((id) => (
        <UnreadableRow key={id} id={id} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
});
