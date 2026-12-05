import type { ApiErrorBody } from '@relay/shared/api';
import type { CoreLogLevel } from '../protocol/from-core';
import type { MalformedFromCore } from '../protocol/read-from-core';
import { MALFORMED_REPLY } from './pending-calls';
import type { PlatformHost } from './platform-host';
import type { TransportRelayBridge } from './transport-relay-bridge';

export interface MalformedTargets {
  readonly bridge: TransportRelayBridge;
  readonly host: PlatformHost;
  readonly log: (level: CoreLogLevel, line: string) => void;
}

const MALFORMED_CALL: ApiErrorBody = {
  code: 'validation_failed',
  message: 'Malformed platform call',
};

export const answerMalformed = (reading: MalformedFromCore, targets: MalformedTargets): void => {
  switch (reading.kind) {
    case 'malformed-call':
      targets.host.refuse(reading.id, MALFORMED_CALL);
      return;
    case 'malformed-result':
      targets.bridge.refuse(reading.id, MALFORMED_REPLY);
      return;
    case 'malformed-stream':
      targets.bridge.dropStream(reading.streamId, MALFORMED_REPLY);
      return;
    case 'malformed':
      targets.log('warn', reading.line);
  }
};
