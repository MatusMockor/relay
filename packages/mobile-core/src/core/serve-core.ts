import type { Clock, Logger } from '@relay/engine';
import { encodeBase64, type LocalCore } from '@relay/local-runtime';
import {
  createIpcErrorReporter,
  createLocalMailHandlers,
  createLocalStreamHandlers,
  createMobileOAuthHandlers,
  createSendHandlers,
  createTaskHandlers,
  IpcInvokeRouter,
  IpcStreamRouter,
  mergeInvokeHandlers,
  MOBILE_OAUTH_INPUTS,
} from '@relay/local-runtime/ipc';
import { LOCAL_USER_ID } from '@relay/store-sqlite/expo';
import { AttachmentCache } from '../files/attachment-cache';
import type { AttachmentFiles } from '../files/attachment-files';
import { AttachmentFileService } from '../mail/attachment-file-service';
import { CidImageLoader } from '../mail/cid-image-loader';
import { MailPageService } from '../mail/mail-page-service';
import { stripThreadBodies } from '../mail/strip-thread-bodies';
import { dispatchMobileRequests, type MobileRequestHandler } from './mobile-requests';

export interface ServedCore {
  readonly invokes: IpcInvokeRouter;
  readonly streams: IpcStreamRouter;
  readonly mobile: MobileRequestHandler;
}

export interface ServeCoreDeps {
  readonly logger: Logger;
  readonly clock: Clock;
  readonly files?: AttachmentFiles | undefined;
}

export const serveCore = (core: LocalCore, deps: ServeCoreDeps): ServedCore => {
  const { logger, clock, files } = deps;
  const pages = new MailPageService({
    bodies: core.services.bodies,
    cidImages: new CidImageLoader({
      attachments: core.services.attachments,
      encodeBase64,
      logger,
    }),
    logger,
  });
  const attachmentFiles = new AttachmentFileService({
    attachments: core.services.attachments,
    cache: files === undefined ? null : new AttachmentCache(files),
    now: () => clock.now().getTime(),
    logger,
  });
  return {
    invokes: new IpcInvokeRouter(
      mergeInvokeHandlers(
        createLocalMailHandlers({
          userId: LOCAL_USER_ID,
          services: core.services,
          sync: core.sync,
          history: core.history,
          hub: core.hub,
        }),
        {
          'local.threads.get': async ({ threadId }) =>
            stripThreadBodies(await core.services.threads.getDetail(LOCAL_USER_ID, threadId)),
        },
        createSendHandlers(core.services, LOCAL_USER_ID),
        createTaskHandlers(core.services, LOCAL_USER_ID),
        createMobileOAuthHandlers(core.oauth),
      ),
      createIpcErrorReporter(logger),
      MOBILE_OAUTH_INPUTS,
    ),
    streams: new IpcStreamRouter(createLocalStreamHandlers(core.hub)),
    mobile: dispatchMobileRequests({
      'mail.page': async (request) => ({
        ok: true,
        data: await pages.build(LOCAL_USER_ID, request),
      }),
      'attachment.file': (request) => attachmentFiles.write(LOCAL_USER_ID, request),
      'attachment.sweep': () => attachmentFiles.sweep(),
    }),
  };
};
