import { useFonts } from 'expo-font';
import { interFonts } from './typography';

export const useRelayFonts = (): boolean => {
  const [loaded, error] = useFonts(interFonts);
  return loaded || error !== null;
};
