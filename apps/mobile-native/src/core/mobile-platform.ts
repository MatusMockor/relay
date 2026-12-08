import type { CoreLogLevel, PlatformServices } from '@relay/mobile-core';
import type { DevRoutes, DevTrust, RawSocketFactory } from '@relay/react-native-node/sockets';

export interface MobilePlatform {
  readonly services: PlatformServices;
  readonly sockets: RawSocketFactory;
  readonly trust: DevTrust;
  readonly routes: DevRoutes;
  readonly log: (level: CoreLogLevel, line: string) => void;
}
