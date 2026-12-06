import { useSyncExternalStore } from 'react';
import { useReducedMotion as useLaunchReducedMotion } from 'react-native-reanimated';
import { reducedMotionSetting, subscribeReducedMotion } from './reduced-motion-setting';

export const useReducedMotion = (): boolean => {
  const launch = useLaunchReducedMotion();
  return useSyncExternalStore(subscribeReducedMotion, reducedMotionSetting) ?? launch;
};
