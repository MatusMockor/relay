import { streamHub } from '@relay/local-runtime';
import type { IpcInvokeHandlers, IpcStreamHandlers } from '@relay/local-runtime/ipc';
import { withReadableFailure } from '../bridge-failure';
import type { DiscordLaunch } from '../discord-launch';
import type { DiscordChecks } from './discord-checks';

const MAX_BUFFERED_EVENTS = 1;

export interface DiscordCheckHandlerDeps {
  readonly checks: Pick<DiscordChecks, 'list'>;
  readonly launch: Pick<DiscordLaunch, 'changes'>;
}

export const createDiscordCheckHandlers = ({
  checks,
}: DiscordCheckHandlerDeps): IpcInvokeHandlers => ({
  'local.discordChecks.list': () => withReadableFailure(() => checks.list()),
});

export const createDiscordCheckStreamHandlers = ({
  launch,
}: DiscordCheckHandlerDeps): IpcStreamHandlers => ({
  'local.discordChecks.changes': (_input, signal) =>
    streamHub(launch.changes, signal, MAX_BUFFERED_EVENTS, () => [{ type: 'changed' }]),
});
