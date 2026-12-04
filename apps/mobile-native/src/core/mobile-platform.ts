import type { CoreLogLevel, PlatformServices } from '@relay/mobile-core';
import type { DevTrust, RawSocketFactory } from '@relay/react-native-node/sockets';

export interface MobilePlatform {
  readonly services: PlatformServices;
  readonly sockets: RawSocketFactory;
  readonly trust: DevTrust;
  readonly log: (level: CoreLogLevel, line: string) => void;
}
