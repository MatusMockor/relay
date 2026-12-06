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
  readonly toCore: readonly ToCore[];
}

export interface ChannelRewrites {
  readonly fromCore?: (message: FromCore) => FromCore;
  readonly toCore?: (message: ToCore) => ToCore;
}

const unchanged = <Message>(message: Message): Message => message;

const tapped = <Message>(
  channel: Channel<Message>,
  seen: Message[],
  rewrite: (message: Message) => Message = unchanged,
): Channel<Message> => ({
  post: (message) => {
    const posted = rewrite(message);
    seen.push(posted);
    return channel.post(posted);
  },
  onMessage: (listener) => channel.onMessage(listener),
});

export const runTappedInProcessCore = (
  platform: MobilePlatform,
  openDatabase: CoreHostInput['openDatabase'],
  files: AttachmentFiles | null = null,
  rewrites: ChannelRewrites = {},
): TappedCore => {
  const pair = createInProcessChannelPair<FromCore, ToCore>();
  const fromCore: FromCore[] = [];
  const toCore: ToCore[] = [];
  const connection = connectAppSide(tapped(pair.app, toCore, rewrites.toCore), platform);
  bootCore(tapped(pair.core, fromCore, rewrites.fromCore), openDatabase, 'in-process', files);
  return { connection, fromCore, toCore };
};
