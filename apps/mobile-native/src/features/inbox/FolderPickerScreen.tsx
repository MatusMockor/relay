import { MAIL_VIEW_LABELS, MAIL_VIEWS, type MailView } from '@relay/client/mobile';
import { useNavigation } from '@react-navigation/native';
import type { RootNavigation } from '../../navigation/routes';
import { PickerChoice } from './PickerChoice';
import { PickerSheet } from './PickerSheet';
import { useInboxScope } from './use-inbox-scope';

export function FolderPickerScreen() {
  const navigation = useNavigation<RootNavigation>();
  const selected = useInboxScope((state) => state.view);
  const selectView = useInboxScope((state) => state.selectView);
  const choose = (view: MailView) => {
    selectView(view);
    navigation.goBack();
  };
  return (
    <PickerSheet title="Priečinok">
      {MAIL_VIEWS.map((view) => (
        <PickerChoice
          key={view}
          label={MAIL_VIEW_LABELS[view]}
          selected={view === selected}
          onSelect={() => {
            choose(view);
          }}
        />
      ))}
    </PickerSheet>
  );
}
