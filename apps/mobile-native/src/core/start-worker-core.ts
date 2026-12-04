import type { CoreConnection } from '@relay/mobile-core';
import {
  createWorkletRuntime,
  scheduleOnRuntime,
  type WorkletRuntime,
} from 'react-native-worklets';
import { installWorkerGlue } from '../../modules/relay-worker-glue';
import { connectAppSide } from './connect-app-side';
import type { MobilePlatform } from './mobile-platform';
import { installWorkerEnvironment, workerMain } from './worker-entry';
import { createWorkerAppChannel } from './worklets-channel';

const runtimesKeptForTheAppLifetime: WorkletRuntime[] = [];

export const startWorkerCore = (platform: MobilePlatform): CoreConnection => {
  const runtime = createWorkletRuntime({ name: 'relay-core' });
  runtimesKeptForTheAppLifetime.push(runtime);
  installWorkerGlue(runtime);
  const app = createWorkerAppChannel(runtime);
  const connection = connectAppSide(app.channel, platform);
  scheduleOnRuntime(runtime, installWorkerEnvironment);
  scheduleOnRuntime(runtime, workerMain, app.receive);
  return connection;
};
