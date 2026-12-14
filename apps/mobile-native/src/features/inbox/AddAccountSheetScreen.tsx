import { StyleSheet, View } from 'react-native';
import { AddAccountChoices } from '../accounts/AddAccountChoices';
import { ADD_ACCOUNT } from './AccountActions';
import { PickerSheet } from './PickerSheet';

export function AddAccountSheetScreen() {
  return (
    <PickerSheet title={ADD_ACCOUNT}>
      <View style={styles.choices}>
        <AddAccountChoices origin="inbox" openForm="replace" />
      </View>
    </PickerSheet>
  );
}

const styles = StyleSheet.create({
  choices: { paddingHorizontal: 20, paddingTop: 8 },
});
