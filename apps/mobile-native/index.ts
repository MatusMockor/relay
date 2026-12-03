import { createDemoMailClient } from '@relay/client/demo';
import { registerRootComponent } from 'expo';
import { createElement } from 'react';
import { App } from './src/app/App';

const client = createDemoMailClient();

registerRootComponent(() => createElement(App, { client }));
