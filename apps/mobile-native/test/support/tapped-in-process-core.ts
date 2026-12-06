import {
  type AttachmentFiles,
  type Channel,
  type CoreConnection,
  type CoreHostInput,
  createInProcessChannelPair,
  type FromCore,
  type ToCore,
} from '@relay/mobile-core';
import { bootCore } from '../../src/core/boot-core';
import { connectAppSide } from '../../src/core/connect-app-side';
import type { MobilePlatform } from '../../src/core/mobile-platform';

export interface TappedCore {
  readonly connection: CoreConnection;
  readonly fromCore: readonly FromCore[];
}

const tapped = (channel: Channel<FromCore>, seen: FromCore[]): Channel<FromCore> => ({
  post: (message) => {
    seen.push(message);
    return channel.post(message);
  },
  onMessage: (listener) => channel.onMessage(listener),
});

export const runTappedInProcessCore = (
  platform: MobilePlatform,
  openDatabase: CoreHostInput['openDatabase'],
  files: AttachmentFiles | null = null,
): TappedCore => {
  const pair = createInProcessChannelPair<FromCore, ToCore>();
  const fromCore: FromCore[] = [];
  const connection = connectAppSide(pair.app, platform);
  bootCore(tapped(pair.core, fromCore), openDatabase, 'in-process', files);
  return { connection, fromCore };
};
