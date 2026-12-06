import {
  type AttachmentFiles,
  type CoreConnection,
  type CoreHostInput,
  createInProcessChannelPair,
  type FromCore,
  type ToCore,
} from '@relay/mobile-core';
import { bootCore } from './boot-core';
import { connectAppSide } from './connect-app-side';
import type { MobilePlatform } from './mobile-platform';

export const runInProcessCore = (
  platform: MobilePlatform,
  openDatabase: CoreHostInput['openDatabase'],
  files: AttachmentFiles | null = null,
): CoreConnection => {
  const pair = createInProcessChannelPair<FromCore, ToCore>();
  const connection = connectAppSide(pair.app, platform);
  bootCore(pair.core, openDatabase, 'in-process', files);
  return connection;
};
