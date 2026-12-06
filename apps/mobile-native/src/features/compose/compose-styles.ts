import { StyleSheet } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';

export const composeStyles = StyleSheet.create({
  field: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 20,
  },
  label: { ...typography.label, width: 64, color: palette.muted },
  input: { ...typography.body, flex: 1, minHeight: 44, paddingVertical: 10, color: palette.fg },
  pressed: { opacity: 0.7 },
});
