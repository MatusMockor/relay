import { Text, View } from 'react-native';
import { useAppServices } from '../../app/app-services';
import type { JournaledSend } from './journaled-send';
import { openJournalEntry } from './reopen-in-composer';
import { appToasts } from '../../ui/toasts';
import {
  DISCARD_FAILED,
  DISCARD_LABEL,
  OPEN_LABEL,
  UNREADABLE_TITLE,
  UNSENT_TITLE,
} from './send-texts';
import { unsentRowStyles as styles } from './unsent-row-styles';
import { UnsentRowAction as RowAction } from './UnsentRowAction';

export function UnsentRow({ entry }: { readonly entry: JournaledSend }) {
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
      <RowAction
        label={OPEN_LABEL}
        about={`${UNSENT_TITLE}, ${entry.subject}, ${OPEN_LABEL}`}
        onPress={() => {
          void openJournalEntry(sends, entry);
        }}
      />
    </View>
  );
}

export function UnreadableRow({ id }: { readonly id: string }) {
  const { sends } = useAppServices();
  return (
    <View style={styles.row}>
      <View style={styles.marker} />
      <View style={styles.text}>
        <Text style={styles.title}>{UNREADABLE_TITLE}</Text>
      </View>
      <RowAction
        label={DISCARD_LABEL}
        about={`${UNREADABLE_TITLE} ${DISCARD_LABEL}`}
        onPress={() => {
          sends.journal.discardUnreadable(id).catch((error: unknown) => {
            sends.log(`The unreadable send ${id} could not be discarded: ${String(error)}`);
            appToasts.show(DISCARD_FAILED);
          });
        }}
      />
    </View>
  );
}
