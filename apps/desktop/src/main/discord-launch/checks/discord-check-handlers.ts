import { streamHub } from '@relay/local-runtime';
import type { IpcInvokeHandlers, IpcStreamHandlers } from '@relay/local-runtime/ipc';
import type { VisibilityGuard } from '../../visibility/visibility-guard';
import { withReadableFailure } from '../bridge-failure';
import type { DiscordLaunch } from '../discord-launch';
import type { DiscordChecks } from './discord-checks';

const MAX_BUFFERED_EVENTS = 1;

export interface DiscordCheckHandlerDeps {
  readonly checksVisibility: Pick<VisibilityGuard, 'assertVisible' | 'stream'>;
  readonly checks: Pick<DiscordChecks, 'list'>;
  readonly launch: Pick<DiscordLaunch, 'changes'>;
}

export const createDiscordCheckHandlers = ({
  checks,
  checksVisibility,
}: DiscordCheckHandlerDeps): IpcInvokeHandlers => ({
  'local.discordChecks.list': async () => {
    await checksVisibility.assertVisible();
    const found = await withReadableFailure(() => checks.list());
    await checksVisibility.assertVisible();
    return found;
  },
});

export const createDiscordCheckStreamHandlers = ({
  checksVisibility,
  launch,
}: DiscordCheckHandlerDeps): IpcStreamHandlers => ({
  'local.discordChecks.changes': (_input, signal) =>
    checksVisibility.stream(signal, (open) =>
      streamHub(launch.changes, open, MAX_BUFFERED_EVENTS, () => [{ type: 'changed' }]),
    ),
});
