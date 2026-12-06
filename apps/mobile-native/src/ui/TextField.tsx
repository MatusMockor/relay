import { type Ref, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  View,
} from 'react-native';
import { palette } from '../theme/palette';
import { typography } from '../theme/typography';

export interface TextFieldProps
  extends Pick<
    TextInputProps,
    | 'autoCapitalize'
    | 'autoComplete'
    | 'keyboardType'
    | 'maxLength'
    | 'onSubmitEditing'
    | 'placeholder'
    | 'returnKeyType'
    | 'secureTextEntry'
    | 'submitBehavior'
    | 'testID'
    | 'textContentType'
  > {
  readonly label: string;
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly accessibilityLabel?: string;
  readonly hint?: string;
  readonly error?: string | null;
  readonly ref?: Ref<TextInputInstance>;
}

export function TextField({
  label,
  value,
  onChangeText,
  accessibilityLabel,
  hint,
  error,
  ref,
  ...input
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const invalid = error !== undefined && error !== null;
  return (
    <View style={styles.field}>
      <Text style={styles.label} accessible={false}>
        {label}
      </Text>
      <TextInput
        {...input}
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={invalid ? error : hint}
        autoCorrect={false}
        placeholderTextColor={palette.muted}
        selectionColor={palette.accent}
        keyboardAppearance="dark"
        onFocus={() => {
          setFocused(true);
        }}
        onBlur={() => {
          setFocused(false);
        }}
        style={[styles.input, focused && styles.focused, invalid && styles.invalid]}
      />
      {invalid ? (
        <Text style={styles.error} accessible={false}>
          {error}
        </Text>
      ) : null}
      {!invalid && hint !== undefined ? (
        <Text style={styles.hint} accessible={false}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { ...typography.caption, fontFamily: typography.label.fontFamily, color: palette.fg3 },
  input: {
    ...typography.body,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.panel,
    color: palette.fg,
  },
  focused: { borderColor: palette.accent, backgroundColor: palette.raised },
  invalid: { borderColor: palette.bad },
  error: { ...typography.caption, color: palette.bad },
  hint: { ...typography.caption, color: palette.muted },
});
