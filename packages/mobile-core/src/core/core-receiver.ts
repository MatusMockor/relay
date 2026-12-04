import { type Logger, ValidationError } from '@relay/engine';
import type { SocketLink } from '@relay/react-native-node/sockets';
import type { FromCore } from '../protocol/from-core';
import { readToCore } from '../protocol/read-to-core';
import type { ToCore } from '../protocol/to-core';
import type { RemotePowerEvents } from './core-ports';
import type { CoreRequests } from './core-requests';
import type { PlatformCalls } from './platform-calls';

export interface CoreReceiverTargets {
  readonly post: (message: FromCore) => void;
  readonly logger: Logger;
  readonly requests: CoreRequests;
  readonly calls: PlatformCalls;
  readonly power: RemotePowerEvents;
  readonly sockets: SocketLink;
  readonly close: () => Promise<void>;
}

const MALFORMED_PLATFORM_RESULT = 'Malformed platform result';

const route = (message: ToCore, targets: CoreReceiverTargets): void => {
  switch (message.type) {
    case 'invoke':
      targets.requests.invoke(message.id, message.envelope);
      return;
    case 'mobile.invoke':
      targets.requests.request(message.id, message.request);
      return;
    case 'stream.start':
      targets.requests.startStream(message.envelope);
      return;
    case 'stream.cancel':
      targets.requests.cancelStream(message.envelope);
      return;
    case 'platform.result':
      targets.calls.settle(message.id, message.result);
      return;
    case 'power':
      targets.power.emit(message.event);
      return;
    case 'socket':
      targets.sockets.receive(message.message);
      return;
    case 'shutdown':
      void targets.close();
  }
};

export const createCoreReceiver =
  (targets: CoreReceiverTargets) =>
  (raw: unknown): void => {
    try {
      const reading = readToCore(raw);
      if (reading.kind === 'reply') {
        targets.post(reading.reply);
        return;
      }
      if (reading.kind === 'malformed-platform-result') {
        targets.calls.refuse(reading.id, new ValidationError(MALFORMED_PLATFORM_RESULT));
        return;
      }
      route(reading.message, targets);
    } catch (error) {
      targets.logger.error('Failed to handle a message to the core', { error });
    }
  };
