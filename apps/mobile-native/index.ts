import { registerRootComponent } from 'expo';
import Constants from 'expo-constants';
import { createElement } from 'react';
import { nativeRefreshTasks } from './modules/relay-worker-glue/refresh-tasks';
import { App } from './src/app/App';
import { quietE2eLogs } from './src/app/quiet-e2e-logs';
import { BACKGROUND_REFRESH_BUDGET_MS } from './src/background/refresh-timing';
import { startBackgroundRefresh } from './src/background/start-background-refresh';
import { BootGate } from './src/session/BootGate';
import { composeMobileClient } from './src/session/compose-mobile-client';
import { SessionOwner } from './src/session/session-owner';

quietE2eLogs(Constants.expoConfig?.extra);

const sessions = new SessionOwner(composeMobileClient);

const logRefresh = (line: string): void => {
  console.log(`[relay-core:info] ${line}`);
};

const refresh = { tasks: nativeRefreshTasks, log: logRefresh };

startBackgroundRefresh({
  api: nativeRefreshTasks,
  hold: (stopped) => sessions.hold('background', stopped),
  budgetMs: BACKGROUND_REFRESH_BUDGET_MS,
  log: logRefresh,
});

registerRootComponent(() =>
  createElement(BootGate, {
    owner: sessions,
    refresh,
    children: ({ client, services }) => createElement(App, { client, services }),
  }),
);
