import assert from 'node:assert/strict';
import type { HubContext } from './hub-context';

export type Traffic = Readonly<Record<string, number>>;

const WRITING = [
  'chat.postMessage',
  'chat.update',
  'chat.delete',
  'reactions.add',
  'files.completeUploadExternal',
] as const;

export const trafficOf = async ({ agents, guard, slack }: HubContext): Promise<Traffic> => ({
  slack: slack.acme.requests.length + slack.beta.requests.length,
  t3: agents.t3.calls.length + agents.t3.oauthCalls.length,
  hermes: agents.hermes.calls.length + agents.hermes.paths.length,
  paperclip: agents.paperclip.requests.length,
  launcher: agents.launcher.state.calls.length,
  discord: (await guard.discordRequests()).length,
});

export const assertSilent = async (
  context: HubContext,
  sources: readonly string[],
): Promise<void> => {
  const traffic = await trafficOf(context);
  assert.deepEqual(
    sources.filter((source) => traffic[source] !== 0),
    [],
    'a source that is not connected gets no request',
  );
};

export const assertNothingWritten = ({ agents, slack }: HubContext): void => {
  const written = [slack.acme, slack.beta].flatMap((stub) =>
    WRITING.flatMap((method) => stub.requestsTo(method)),
  );
  assert.equal(written.length, 0, 'nothing was written to Slack');
  assert.equal(agents.launcher.threads.length, 0, 'no T3 Code thread was started');
};
