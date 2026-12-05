import { registerRootComponent } from 'expo';
import { createElement } from 'react';
import { App } from './src/app/App';
import { BootGate } from './src/session/BootGate';
import { composeMobileClient } from './src/session/compose-mobile-client';

registerRootComponent(() =>
  createElement(BootGate, {
    compose: composeMobileClient,
    children: ({ client, services }) => createElement(App, { client, services }),
  }),
);
