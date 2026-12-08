import { randomFillSync } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DeferredQueue } from '@relay/client';
import {
  type CoreConnection,
  type CoreHostInput,
  type CorePowerEvent,
  createInProcessChannelPair,
  type FromCore,
  type MobileCoreOptions,
  type ToCore,
} from '@relay/mobile-core';
import { createDevTrust, type RawSocketFactory } from '@relay/react-native-node/sockets';
import {
  nodeRawSocketFactory,
  routeCommonJsSocketsToShims,
  TEST_TRUST_PINS,
} from '@relay/react-native-node/testing';
import { openDatabase } from '@relay/store-sqlite';
import { connectAppSide } from '../../src/core/connect-app-side';
import type { MobilePlatform } from '../../src/core/mobile-platform';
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

export interface SessionWorldOptions {
  readonly boot?: 'normal' | 'never' | 'fail-first';
  readonly sockets?: RawSocketFactory;
}

export interface SessionWorld {
  readonly owner: SessionOwner;
  readonly tap: CoreTap;
  readonly folder: NodeJournalFolder;
  readonly time: RecordingBackgroundTime;
  readonly logs: string[];
  readonly boots: () => number;
  readonly powerPosts: () => CorePowerEvent[];
  readonly startOrder: () => readonly string[];
}

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

const missingDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(join(tmpdir(), 'relay-missing-directory', 'relay.sqlite'), {
    transactionScope: 'explicit',
    readonly: true,
  });

const powerOf = (messages: readonly ToCore[]): CorePowerEvent[] =>
  messages.flatMap((message) => (message.type === 'power' ? [message.event] : []));

const neverBootingCore = (platform: MobilePlatform): CoreConnection =>
  connectAppSide(createInProcessChannelPair<FromCore, ToCore>().app, platform);

export const startSessionWorld = (
  cleanups: Cleanups,
  { boot = 'normal', sockets = nodeRawSocketFactory }: SessionWorldOptions = {},
): SessionWorld => {
  cleanups.push(routeCommonJsSocketsToShims());
  const temp = tempJournalFolder();
  cleanups.push(temp.cleanup);
  const logs: string[] = [];
  const time = new RecordingBackgroundTime();
  const platform = { ...memoryPlatform(createDevTrust(TEST_TRUST_PINS), logs), sockets };
  const sent: (readonly ToCore[])[] = [];
  const sendQueue = new DeferredQueue();
  const tap = new CoreTap();
  const order: string[] = [];
  const closed = (connection: CoreConnection): CoreConnection => ({
    ...connection,
    shutdown: () =>
      connection.shutdown().then(() => {
        order.push('closed');
      }),
  });
  const startCore = (options: MobileCoreOptions): CoreConnection => {
    order.push('core');
    if (boot === 'never') {
      sent.push([]);
      return closed(neverBootingCore(platform));
    }
    const database = boot === 'fail-first' && sent.length === 0 ? missingDatabase : memoryDatabase;
    const tapped = runTappedInProcessCore(platform, database, null, {}, tap, options);
    sent.push(tapped.toCore);
    return closed(tapped.connection);
  };
  const parts: SessionParts = {
    startCore,
    options: {},
    urls: new RecordingUrlOpener(),
    composeSends: () =>
      createSendServices({
        files: new VersionedJournalFiles(temp.folder),
        queue: sendQueue,
        time,
        random: (bytes) => {
          order.push('random');
          randomFillSync(bytes);
        },
        now: () => new Date(),
        log: (line) => logs.push(line),
      }),
    sendQueue,
    composeOpening: () => {
      order.push('opening');
      return { share: recordingShare().share, root: NO_ROOT, nonce: sequentialNonces() };
    },
    log: (level, line) => logs.push(`${level}: ${line}`),
    dispose: () => undefined,
  };
  const owner = new SessionOwner((kind) => composeSession(kind, parts));
  cleanups.push(() => owner.release());
  return {
    owner,
    tap,
    folder: temp.folder,
    time,
    logs,
    boots: () => sent.length,
    powerPosts: () => sent.flatMap(powerOf),
    startOrder: () => order,
  };
};
