import { mergeEntries, parseRecipients, type RecipientEntry } from '@relay/client';
import { splitRecipientText } from '@relay/client/mobile';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { palette } from '../../theme/palette';
import { composeStyles } from './compose-styles';
import { FieldProblem } from './FieldProblem';
import { RecipientChip } from './RecipientChip';

export interface RecipientFieldProps {
  readonly entries: readonly RecipientEntry[];
  readonly text: string;
  readonly problem: string | null;
  readonly onChange: (entries: readonly RecipientEntry[], text: string) => void;
  readonly onNext: () => void;
  readonly autoFocus?: boolean;
}

export function RecipientField(props: RecipientFieldProps) {
  const { entries, text, problem, onChange, onNext, autoFocus = false } = props;
  const add = (finished: string, rest: string): void => {
    onChange(mergeEntries(entries, parseRecipients(finished)), rest);
  };
  const finish = (): void => {
    if (text.trim() === '') {
      return;
    }
    add(text, '');
  };
  return (
    <View style={composeStyles.field}>
      <View style={[composeStyles.row, styles.row]}>
        <Text style={[composeStyles.label, styles.label]} accessible={false}>
          Komu
        </Text>
        <View style={styles.chips}>
          {entries.map((entry, index) => (
            <RecipientChip
              key={entry.address.email.toLowerCase()}
              entry={entry}
              onRemove={() => {
                onChange(
                  entries.filter((_entry, position) => position !== index),
                  text,
                );
              }}
            />
          ))}
          <TextInput
            accessibilityLabel="Komu"
            autoFocus={autoFocus}
            accessibilityHint={problem ?? undefined}
            value={text}
            onChangeText={(value) => {
              const { finished, rest } = splitRecipientText(value);
              add(finished, rest);
            }}
            onBlur={finish}
            onSubmitEditing={() => {
              finish();
              onNext();
            }}
            onKeyPress={({ nativeEvent }) => {
              if (nativeEvent.key !== 'Backspace' || text !== '' || entries.length === 0) {
                return;
              }
              onChange(entries.slice(0, -1), '');
            }}
            submitBehavior="submit"
            returnKeyType="next"
            keyboardType="email-address"
            textContentType="emailAddress"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            keyboardAppearance="dark"
            selectionColor={palette.accent}
            style={[composeStyles.input, styles.input]}
          />
        </View>
      </View>
      {problem === null ? null : <FieldProblem text={problem} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'flex-start', paddingVertical: 6 },
  label: { paddingTop: 12 },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
  input: { minWidth: 120 },
});
