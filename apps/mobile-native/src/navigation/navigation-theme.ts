import { DarkTheme, type Theme } from '@react-navigation/native';
import { palette } from '../theme/palette';
import { fontFamily } from '../theme/typography';

export const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    primary: palette.accent,
    background: palette.bg,
    card: palette.bg,
    text: palette.fg,
    border: palette.line,
    notification: palette.bad,
  },
  fonts: {
    regular: { fontFamily: fontFamily.regular, fontWeight: '400' },
    medium: { fontFamily: fontFamily.medium, fontWeight: '500' },
    bold: { fontFamily: fontFamily.semiBold, fontWeight: '600' },
    heavy: { fontFamily: fontFamily.semiBold, fontWeight: '600' },
  },
};
