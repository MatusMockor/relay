import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo } from 'react-native';

export const useAnnouncement = (text: string | null): void => {
  const focused = useRef(false);
  focused.current = useIsFocused();
  useEffect(() => {
    if (text === null || !focused.current) {
      return;
    }
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
};
