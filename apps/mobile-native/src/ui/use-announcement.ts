import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';

export const useAnnouncement = (text: string | null): void => {
  useEffect(() => {
    if (text === null) {
      return;
    }
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
};
