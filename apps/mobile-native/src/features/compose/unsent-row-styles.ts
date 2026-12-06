import { StyleSheet } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';

export const unsentRowStyles = StyleSheet.create({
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
