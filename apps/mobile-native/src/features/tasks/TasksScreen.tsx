import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Screen } from '../../ui/Screen';
import { useAccountScope } from '../inbox/use-account-scope';
import { AccountControl } from '../scope/AccountControl';
import { TaskList } from './TaskList';

export function TasksScreen() {
  const { scope } = useAccountScope();
  return (
    <Screen edges={['top', 'right', 'left']}>
      <View style={styles.header}>
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
          Moje úlohy
        </Text>
        <AccountControl />
      </View>
      <TaskList key={scope} scope={scope} />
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
