import type { IpcResult } from '@relay/shared/ipc';
import type {
  MobileRequest,
  MobileRequestKind,
  MobileRequestOf,
  MobileResult,
  MobileResultOf,
} from '../protocol/mobile-request';

export type MobileRequestHandlers = {
  readonly [Kind in MobileRequestKind]: (
    request: MobileRequestOf<Kind>,
  ) => Promise<IpcResult<MobileResultOf<Kind>>>;
};

export type MobileRequestHandler = (request: MobileRequest) => Promise<IpcResult<MobileResult>>;

export const dispatchMobileRequests =
  (handlers: MobileRequestHandlers): MobileRequestHandler =>
  (request) => {
    switch (request.kind) {
      case 'mail.page':
        return handlers['mail.page'](request);
      case 'attachment.file':
        return handlers['attachment.file'](request);
      case 'attachment.sweep':
        return handlers['attachment.sweep'](request);
    }
  };
