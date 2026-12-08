import {
  type AttachmentFiles,
  type Channel,
  type CoreConnection,
  type CoreHostInput,
  createInProcessChannelPair,
  type FromCore,
  type MobileCoreOptions,
  type ToCore,
} from '@relay/mobile-core';
import { bootCore } from '../../src/core/boot-core';
import { connectAppSide } from '../../src/core/connect-app-side';
import type { MobilePlatform } from '../../src/core/mobile-platform';
import { CoreTap } from './core-tap';

export interface TappedCore {
  readonly connection: CoreConnection;
  readonly fromCore: readonly FromCore[];
  readonly toCore: readonly ToCore[];
  readonly tap: CoreTap;
}

export interface ChannelRewrites {
  readonly fromCore?: (message: FromCore) => FromCore;
  readonly toCore?: (message: ToCore) => ToCore;
}

const unchanged = <Message>(message: Message): Message => message;

const tappedCoreSide = (
  channel: Channel<FromCore>,
  seen: FromCore[],
  tap: CoreTap,
  rewrite: (message: FromCore) => FromCore = unchanged,
): Channel<FromCore> => ({
  post: (message) => {
    const posted = rewrite(message);
    seen.push(posted);
    let accepted = true;
    tap.fromCore(posted, (delivered) => {
      accepted = channel.post(delivered);
    });
    return accepted;
  },
  onMessage: (listener) => channel.onMessage(listener),
});

const tappedAppSide = (
  channel: Channel<ToCore>,
  core: Channel<FromCore>,
  seen: ToCore[],
  tap: CoreTap,
  rewrite: (message: ToCore) => ToCore = unchanged,
): Channel<ToCore> => ({
  post: (message) => {
    const posted = rewrite(message);
    seen.push(posted);
    let accepted = true;
    tap.toCore(
      posted,
      (forwarded) => {
        accepted = channel.post(forwarded);
      },
      (answer) => {
        core.post(answer);
      },
    );
    return accepted;
  },
  onMessage: (listener) => channel.onMessage(listener),
});

export const runTappedInProcessCore = (
  platform: MobilePlatform,
  openDatabase: CoreHostInput['openDatabase'],
  files: AttachmentFiles | null = null,
  rewrites: ChannelRewrites = {},
  tap: CoreTap = new CoreTap(),
  options: MobileCoreOptions = {},
): TappedCore => {
  const pair = createInProcessChannelPair<FromCore, ToCore>();
  const fromCore: FromCore[] = [];
  const toCore: ToCore[] = [];
  const connection = connectAppSide(
    tappedAppSide(pair.app, pair.core, toCore, tap, rewrites.toCore),
    platform,
  );
  bootCore(
    tappedCoreSide(pair.core, fromCore, tap, rewrites.fromCore),
    openDatabase,
    'in-process',
    files,
    options,
  );
  return { connection, fromCore, toCore, tap };
};
