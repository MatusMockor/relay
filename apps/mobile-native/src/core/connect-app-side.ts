import {
  type Channel,
  connectCore,
  type CoreConnection,
  CoreLogLevelSchema,
  type ToCore,
} from '@relay/mobile-core';
import { SocketHost } from '@relay/react-native-node/sockets';
import type { MobilePlatform } from './mobile-platform';

const SocketLogLevelSchema = CoreLogLevelSchema.catch('warn');

export const connectAppSide = (
  channel: Channel<ToCore>,
  platform: MobilePlatform,
): CoreConnection => {
  const toCore = { postSocket: (_message: unknown): boolean => false };
  const sockets = new SocketHost(
    platform.sockets,
    (message) => toCore.postSocket(message),
    platform.trust,
    (level, line) => {
      platform.log(SocketLogLevelSchema.parse(level), `[sockets] ${line}`);
    },
    platform.routes,
  );
  const connection = connectCore({
    channel,
    platform: platform.services,
    sockets,
    log: platform.log,
  });
  toCore.postSocket = (message) => connection.postSocket(message);
  return connection;
};
