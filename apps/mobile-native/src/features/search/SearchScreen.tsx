import { useSearchText } from '@relay/client/react';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Screen } from '../../ui/Screen';
import { AccountControl } from '../scope/AccountControl';
import { SearchField } from './SearchField';
import { SearchResults } from './SearchResults';

export function SearchScreen() {
  const { text, query, setText } = useSearchText();
  return (
    <Screen edges={['top', 'right', 'left']}>
      <View style={styles.header}>
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
          Hľadať
        </Text>
        <AccountControl />
      </View>
      <SearchField text={text} onChange={setText} />
      <SearchResults text={text} query={query} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  title: { ...typography.title, flexShrink: 1, marginRight: 'auto', color: palette.fg },
});
