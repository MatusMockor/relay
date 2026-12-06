import { installMailDom } from '@relay/client/mail-dom';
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

export function workerMain(toApp: (message: unknown) => void): void {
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
      );
    },
  );
}
