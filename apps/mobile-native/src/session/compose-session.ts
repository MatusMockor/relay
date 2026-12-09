import { DEFAULT_UNDO_SEND_MS, type DeferredQueue } from '@relay/client';
import type { UrlOpener } from '@relay/local-runtime';
import type { CoreConnection, CoreLogLevel, MobileCoreOptions } from '@relay/mobile-core';
import type { RefreshTaskApi } from '../background/refresh-task-api';
import { RegistrationGate } from '../features/accounts/registration-gate';
import { RemovalLog } from '../features/accounts/removal-log';
import type { SendServices } from '../features/compose/send-services';
import { type AttachmentOpenerDeps, createAttachmentOpener } from '../platform/attachment-opener';
import { sendAwarePower } from '../platform/send-power';
import { coreGoogleSignIn } from './core-google-sign-in';
import { coreMailPages } from './core-mail-pages';
import { mobileMailClient } from './mobile-mail-client';
import type { MobileSession } from './mobile-session';
import { sessionClient } from './session-client';
import type { SessionKind } from './session-owner';
import { startWhenActive, type StopStarted } from './start-when-active';

export interface SessionParts {
  readonly startCore: (options: MobileCoreOptions) => CoreConnection;
  readonly options: MobileCoreOptions;
  readonly urls: UrlOpener;
  readonly composeSends: () => SendServices;
  readonly sendQueue: DeferredQueue;
  readonly composeOpening: () => Omit<AttachmentOpenerDeps, 'request'>;
  readonly log: (level: CoreLogLevel, line: string) => void;
  readonly dispose: () => void;
  readonly backgroundRefresh?: Pick<RefreshTaskApi, 'simulateForTesting'>;
}

const coreOptionsFor = (kind: SessionKind, options: MobileCoreOptions): MobileCoreOptions =>
  kind === 'background' ? { ...options, initialPower: 'suspend' } : options;

const sweepAttachmentsAfterBoot = (connection: CoreConnection, parts: SessionParts): void => {
  connection.ready
    .then(() => connection.request({ kind: 'attachment.sweep' }))
    .then(
      (result) => {
        if (!result.ok) {
          parts.log('warn', `relay-core attachment sweep failed: ${result.error.code}`);
        }
      },
      () => undefined,
    );
};

const startSendPower = (
  kind: SessionKind,
  connection: CoreConnection,
  sends: SendServices,
): StopStarted => {
  const start = (): StopStarted =>
    sendAwarePower(connection, {
      background: sends.background,
      drafts: sends.drafts,
      log: sends.log,
    }).start();
  return kind === 'background' ? startWhenActive(start) : start();
};

export const composeSession = (kind: SessionKind, parts: SessionParts): MobileSession => {
  const connection = parts.startCore(coreOptionsFor(kind, parts.options));
  const sends = parts.composeSends();
  const stopPower = startSendPower(kind, connection, sends);
  const removals = new RemovalLog();
  const client = sessionClient(mobileMailClient(connection.bridge), sends, removals);
  sweepAttachmentsAfterBoot(connection, parts);
  return {
    client,
    services: {
      pages: coreMailPages(connection),
      urls: parts.urls,
      attachments: createAttachmentOpener({
        ...parts.composeOpening(),
        request: connection.request,
      }),
      now: () => new Date(),
      undoSendMs: DEFAULT_UNDO_SEND_MS,
      sendQueue: parts.sendQueue,
      sends,
      removals,
      google: coreGoogleSignIn(connection.bridge),
      signIns: new RegistrationGate(),
      backgroundRefresh: parts.backgroundRefresh,
    },
    connection: {
      ...connection,
      shutdown: () => {
        stopPower();
        parts.dispose();
        client.dispose();
        return connection.shutdown();
      },
    },
  };
};
