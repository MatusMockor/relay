import {
  DELETE_FOREVER_CANCEL,
  DELETE_FOREVER_LABEL,
  DELETE_FOREVER_MESSAGE,
  DELETE_FOREVER_TITLE,
} from '@relay/client/mobile';
import { Alert } from 'react-native';

export const confirmDeleteForever = (confirmed: () => void): void => {
  Alert.alert(DELETE_FOREVER_TITLE, DELETE_FOREVER_MESSAGE, [
    { text: DELETE_FOREVER_CANCEL, style: 'cancel' },
    { text: DELETE_FOREVER_LABEL, style: 'destructive', onPress: confirmed },
  ]);
};
