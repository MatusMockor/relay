import { registerRootComponent } from 'expo';
import Constants from 'expo-constants';
import { createElement } from 'react';
import { App } from './src/app/App';
import { quietE2eLogs } from './src/app/quiet-e2e-logs';
import { BootGate } from './src/session/BootGate';
import { composeMobileClient } from './src/session/compose-mobile-client';
import { SessionOwner } from './src/session/session-owner';

quietE2eLogs(Constants.expoConfig?.extra);

const sessions = new SessionOwner(composeMobileClient);

registerRootComponent(() =>
  createElement(BootGate, {
    owner: sessions,
    children: ({ client, services }) => createElement(App, { client, services }),
  }),
);
