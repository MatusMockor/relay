import { registerRootComponent } from 'expo';
import Constants from 'expo-constants';
import { createElement } from 'react';
import { App } from './src/app/App';
import { quietE2eLogs } from './src/app/quiet-e2e-logs';
import { BootGate } from './src/session/BootGate';
import { composeMobileClient } from './src/session/compose-mobile-client';

quietE2eLogs(Constants.expoConfig?.extra);

registerRootComponent(() =>
  createElement(BootGate, {
    compose: composeMobileClient,
    children: ({ client, services }) => createElement(App, { client, services }),
  }),
);
