import { StyleSheet, View } from 'react-native';
import { UnreadableRow, UnsentRow } from './UnsentMailRows';
import { useUnsentMails } from './use-unsent-mails';

export function UnsentMails() {
  const { entries, unreadable } = useUnsentMails();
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
