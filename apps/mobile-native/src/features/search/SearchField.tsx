import { useRef } from 'react';
import { Pressable, StyleSheet, TextInput, type TextInputInstance, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { SearchTabIcon } from '../../ui/tab-icons';

export interface SearchFieldProps {
  readonly text: string;
  readonly onChange: (text: string) => void;
}

export function SearchField({ text, onChange }: SearchFieldProps) {
  const field = useRef<TextInputInstance>(null);
  return (
    <View style={styles.field}>
      <SearchTabIcon color={palette.muted} />
      <TextInput
        ref={field}
        value={text}
        onChangeText={onChange}
        accessibilityLabel="Hľadať v pošte"
        placeholder="Odosielateľ alebo predmet"
        placeholderTextColor={palette.muted}
        returnKeyType="search"
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect={false}
        keyboardAppearance="dark"
        spellCheck={false}
        textContentType="none"
        selectionColor={palette.accent}
        style={styles.input}
      />
      {text === '' ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Vymazať hľadanie"
          onPress={() => {
            onChange('');
            field.current?.focus();
          }}
          style={({ pressed }) => [styles.clear, pressed ? styles.pressed : null]}
        >
          <View importantForAccessibility="no-hide-descendants" style={styles.cross}>
            <View style={[styles.bar, styles.forward]} />
            <View style={[styles.bar, styles.backward]} />
          </View>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    marginHorizontal: 20,
    marginBottom: 8,
    paddingLeft: 10,
    borderRadius: 12,
    backgroundColor: palette.raised,
  },
  input: { ...typography.body, flex: 1, minHeight: 44, color: palette.fg },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  cross: { width: 14, height: 14 },
  bar: {
    position: 'absolute',
    top: 6,
    left: 0,
    width: 14,
    height: 2,
    borderRadius: 1,
    backgroundColor: palette.fg2,
  },
  forward: { transform: [{ rotate: '45deg' }] },
  backward: { transform: [{ rotate: '-45deg' }] },
});
