import { randomFillSync } from 'node:crypto';
import { DeferredQueue } from '@relay/client';
import type { CoreHostInput, CorePowerEvent, ToCore } from '@relay/mobile-core';
import { createDevTrust } from '@relay/react-native-node/sockets';
import { routeCommonJsSocketsToShims, TEST_TRUST_PINS } from '@relay/react-native-node/testing';
import { openDatabase } from '@relay/store-sqlite';
import { VersionedJournalFiles } from '../../src/features/compose/journal-files';
import { createSendServices } from '../../src/features/compose/send-services';
import { composeSession, type SessionParts } from '../../src/session/compose-session';
import { SessionOwner } from '../../src/session/session-owner';
import { NO_ROOT, sequentialNonces } from './attachment-opening';
import { CoreTap } from './core-tap';
import { memoryPlatform } from './memory-platform';
import { type NodeJournalFolder, tempJournalFolder } from './node-journal-folder';
import { RecordingBackgroundTime } from './recording-background-time';
import { recordingShare } from './recording-share';
import { RecordingUrlOpener } from './recording-url-opener';
import type { Cleanups } from './send-world';
import { runTappedInProcessCore } from './tapped-in-process-core';

export interface SessionWorld {
  readonly owner: SessionOwner;
  readonly folder: NodeJournalFolder;
  readonly time: RecordingBackgroundTime;
  readonly logs: string[];
  readonly boots: () => number;
  readonly powerPosts: () => CorePowerEvent[];
}

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

const powerOf = (messages: readonly ToCore[]): CorePowerEvent[] =>
  messages.flatMap((message) => (message.type === 'power' ? [message.event] : []));

export const startSessionWorld = (cleanups: Cleanups): SessionWorld => {
  cleanups.push(routeCommonJsSocketsToShims());
  const temp = tempJournalFolder();
  cleanups.push(temp.cleanup);
  const logs: string[] = [];
  const time = new RecordingBackgroundTime();
  const platform = memoryPlatform(createDevTrust(TEST_TRUST_PINS), logs);
  const sent: (readonly ToCore[])[] = [];
  const sendQueue = new DeferredQueue();
  const parts: SessionParts = {
    startCore: (options) => {
      const tapped = runTappedInProcessCore(
        platform,
        memoryDatabase,
        null,
        {},
        new CoreTap(),
        options,
      );
      sent.push(tapped.toCore);
      return tapped.connection;
    },
    options: {},
    urls: new RecordingUrlOpener(),
    sends: createSendServices({
      files: new VersionedJournalFiles(temp.folder),
      queue: sendQueue,
      time,
      random: (bytes) => {
        randomFillSync(bytes);
      },
      now: () => new Date(),
      log: (line) => logs.push(line),
    }),
    sendQueue,
    opening: { share: recordingShare().share, root: NO_ROOT, nonce: sequentialNonces() },
    log: (level, line) => logs.push(`${level}: ${line}`),
    dispose: () => undefined,
  };
  const owner = new SessionOwner((kind) => composeSession(kind, parts));
  cleanups.push(() => owner.release());
  return {
    owner,
    folder: temp.folder,
    time,
    logs,
    boots: () => sent.length,
    powerPosts: () => sent.flatMap(powerOf),
  };
};
