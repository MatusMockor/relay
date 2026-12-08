import {
  type PlatformServices,
  refusingAuthBrowser,
  refusingTokenEndpoint,
} from '@relay/mobile-core';
import type { MobileGoogleConfig } from '@relay/shared/domain';
import { ExpoAuthBrowser } from './expo-auth-browser';
import { NativeTokenEndpoint } from './native-token-endpoint';

export type GooglePlatformServices = Pick<PlatformServices, 'authBrowser' | 'tokenEndpoint'>;

export const googlePlatformServices = (
  config: MobileGoogleConfig | undefined,
): GooglePlatformServices => {
  if (config === undefined) {
    return { authBrowser: refusingAuthBrowser, tokenEndpoint: refusingTokenEndpoint };
  }
  return {
    authBrowser: new ExpoAuthBrowser(config),
    tokenEndpoint: new NativeTokenEndpoint(config),
  };
};
