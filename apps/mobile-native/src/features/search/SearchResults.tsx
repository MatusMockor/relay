import { hashKey } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { useAccountScope } from '../inbox/use-account-scope';
import { LocalResults } from './LocalResults';

export interface SearchResultsProps {
  readonly text: string;
  readonly query: string | null;
}

export function SearchResults({ text, query }: SearchResultsProps) {
  const { scope } = useAccountScope();
  if (text.trim() === '') {
    return (
      <View style={styles.hint}>
        <Text style={styles.message}>Hľadaj podľa odosielateľa alebo predmetu.</Text>
      </View>
    );
  }
  return <LocalResults key={hashKey([query, scope])} query={query} />;
}

const styles = StyleSheet.create({
  hint: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  message: { ...typography.body, color: palette.fg2, textAlign: 'center' },
});
