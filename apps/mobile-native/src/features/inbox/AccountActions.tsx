import { StyleSheet, View } from 'react-native';
import { palette } from '../../theme/palette';
import { PickerAction } from './PickerAction';

export const ADD_ACCOUNT = 'Pridať účet';
export const MANAGE_ACCOUNTS = 'Spravovať účty';

export interface AccountActionsProps {
  readonly onAdd: () => void;
  readonly onManage: () => void;
}

export function AccountActions({ onAdd, onManage }: AccountActionsProps) {
  return (
    <View style={styles.section}>
      <PickerAction
        label={ADD_ACCOUNT}
        hint="Ponúkne prihlásenie cez Google alebo pridanie IMAP účtu"
        symbol="plus"
        onPress={onAdd}
      />
      <PickerAction
        label={MANAGE_ACCOUNTS}
        hint="Otvorí zoznam účtov"
        symbol="gearshape"
        onPress={onManage}
        opensScreen
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line,
  },
});
