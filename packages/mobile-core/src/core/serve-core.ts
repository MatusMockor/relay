import type { Logger } from '@relay/engine';
import { encodeBase64, type LocalCore } from '@relay/local-runtime';
import {
  createIpcErrorReporter,
  createLocalMailHandlers,
  createLocalStreamHandlers,
  IpcInvokeRouter,
  IpcStreamRouter,
} from '@relay/local-runtime/ipc';
import { LOCAL_USER_ID } from '@relay/store-sqlite/expo';
import { CidImageLoader } from '../mail/cid-image-loader';
import type { MailPageResult } from '../mail/mail-page-result';
import { MailPageService } from '../mail/mail-page-service';
import type { MobileRequest } from '../protocol/mobile-request';

export type MobileRequestHandler = (request: MobileRequest) => Promise<MailPageResult>;

export interface ServedCore {
  readonly invokes: IpcInvokeRouter;
  readonly streams: IpcStreamRouter;
  readonly mobile: MobileRequestHandler;
}

export const serveCore = (core: LocalCore, logger: Logger): ServedCore => {
  const pages = new MailPageService({
    bodies: core.services.bodies,
    cidImages: new CidImageLoader({
      attachments: core.services.attachments,
      encodeBase64,
      logger,
    }),
    logger,
  });
  return {
    invokes: new IpcInvokeRouter(
      createLocalMailHandlers({
        userId: LOCAL_USER_ID,
        services: core.services,
        sync: core.sync,
        history: core.history,
        hub: core.hub,
      }),
      createIpcErrorReporter(logger),
    ),
    streams: new IpcStreamRouter(createLocalStreamHandlers(core.hub)),
    mobile: (request) => pages.build(LOCAL_USER_ID, request),
  };
};
