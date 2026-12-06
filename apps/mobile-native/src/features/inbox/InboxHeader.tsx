import { MAIL_VIEW_LABELS } from '@relay/client/mobile';
import { useNavigation } from '@react-navigation/native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MainTabNavigation } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Chevron } from '../../ui/Chevron';
import { AccountControl } from '../scope/AccountControl';
import { ComposeButton } from './ComposeButton';
import { useInboxScope } from './use-inbox-scope';

export function InboxHeader() {
  const navigation = useNavigation<MainTabNavigation>();
  const view = useInboxScope((state) => state.view);
  const title = MAIL_VIEW_LABELS[view];
  const openFolders = (): void => {
    navigation.navigate('FolderPicker');
  };
  return (
    <View style={styles.header}>
      <Pressable
        accessible={false}
        onPress={openFolders}
        style={({ pressed }) => [styles.folder, pressed ? styles.pressed : null]}
      >
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
          {title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Priečinok: ${title}`}
          accessibilityHint="Otvorí výber priečinka"
          onPress={openFolders}
          style={styles.chevron}
        >
          <Chevron />
        </Pressable>
      </Pressable>
      <AccountControl />
      <ComposeButton />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  folder: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    marginRight: 'auto',
  },
  title: { ...typography.title, flexShrink: 1, color: palette.fg },
  chevron: {
    width: 44,
    height: 44,
    marginHorizontal: -18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
});
