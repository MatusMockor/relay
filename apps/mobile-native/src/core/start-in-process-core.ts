import { installMailDom } from '@relay/client/mail-dom';
import type { CoreConnection, MobileCoreOptions } from '@relay/mobile-core';
import { installWorkerGlobals } from '@relay/react-native-node';
import { installMainRuntimeGlue } from '../../modules/relay-worker-glue';
import type { MobilePlatform } from './mobile-platform';
import { nativeAttachmentFiles } from './native-attachment-files';
import { nativeLogOf, nativeRandomOf } from './native-globals';
import { openInProcessDatabase } from './open-in-process-database';
import { runInProcessCore } from './run-in-process-core';

export const startInProcessCore = (
  platform: MobilePlatform,
  options: MobileCoreOptions,
): CoreConnection => {
  installMainRuntimeGlue();
  installWorkerGlobals({
    getRandomValues: nativeRandomOf(globalThis),
    log: nativeLogOf(globalThis),
  });
  installMailDom();
  return runInProcessCore(platform, openInProcessDatabase, nativeAttachmentFiles(), options);
};
