import type { ThreadSummary } from '@relay/shared';
import { Icon } from '@relay/ui';
import type { Command } from '../palette/use-commands';
import { LAUNCHER_TITLE } from './launcher-labels';
import { openLauncher } from './launcher-store';

export const launcherCommand = (thread: ThreadSummary, sub: string | undefined): Command => ({
  id: 'launcher',
  label: `${LAUNCHER_TITLE}…`,
  sub,
  keys: [],
  icon: <Icon name="robot" />,
  alias: 'agent t3 kod oprava skontrolovat v kode claude codex',
  run: () => {
    openLauncher({ kind: 'mail', threadId: thread.id });
  },
});
