import { Alert } from 'react-native';
import {
  MISSING_SUBJECT_BACK,
  MISSING_SUBJECT_MESSAGE,
  MISSING_SUBJECT_SEND,
  MISSING_SUBJECT_TITLE,
} from './send-texts';

export interface MissingSubjectChoice {
  readonly onBack: () => void;
  readonly onSend: () => void;
  readonly onDismiss: () => void;
}

export const confirmMissingSubject = ({
  onBack,
  onSend,
  onDismiss,
}: MissingSubjectChoice): void => {
  Alert.alert(
    MISSING_SUBJECT_TITLE,
    MISSING_SUBJECT_MESSAGE,
    [
      { text: MISSING_SUBJECT_BACK, style: 'cancel', onPress: onBack },
      { text: MISSING_SUBJECT_SEND, onPress: onSend },
    ],
    { cancelable: true, onDismiss },
  );
};
