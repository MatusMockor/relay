import { installMailDom } from '@relay/client/mail-dom';
import type { MobileCoreOptions } from '@relay/mobile-core';
import { scheduleOnRN } from 'react-native-worklets';
import { bootCore } from './boot-core';
import { nativeAttachmentFiles } from './native-attachment-files';
import { openWorkerDatabase } from './open-worker-database';
import { bootWorkerCore, prepareWorkerGlobals } from './worker-boot';
import { createWorkerCoreChannel } from './worklets-channel';

export function installWorkerEnvironment(): void {
  'worklet';
  prepareWorkerGlobals();
}

export function workerMain(toApp: (message: unknown) => void, options: MobileCoreOptions): void {
  'worklet';
  bootWorkerCore(
    (message) => {
      scheduleOnRN(toApp, message);
    },
    () => {
      installMailDom();
      bootCore(
        createWorkerCoreChannel(toApp),
        openWorkerDatabase,
        'worker',
        nativeAttachmentFiles(),
        options,
      );
    },
  );
}
