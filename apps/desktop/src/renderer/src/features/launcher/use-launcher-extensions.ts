import type { MessageMenuExtension } from '../messenger/message/message-actions';
import { LAUNCHER_TITLE } from './launcher-labels';
import { openLauncher } from './launcher-store';
import { useLauncherEnabled } from './use-launcher-client';

const OFF: readonly MessageMenuExtension[] = [];

const ON: readonly MessageMenuExtension[] = [
  {
    id: 'launcher',
    label: `${LAUNCHER_TITLE}…`,
    shortcut: { label: LAUNCHER_TITLE, icon: 'robot', key: 'h' },
    run: (message) => {
      openLauncher({ kind: 'slack', message });
    },
  },
];

export const useLauncherExtensions = (): readonly MessageMenuExtension[] =>
  useLauncherEnabled() ? ON : OFF;
