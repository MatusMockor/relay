import { createHash, randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { FakeToolFailure } from './failure';
import { type FakeAccess, type FakeEnvironment, isAbove, lowerOf } from './model';
import type { FakeSession, FakeThread } from './model';
import type { FakeT3State } from './state';
import type { ThreadLaunchInput } from './tool-schemas';

type LaunchInput = z.infer<typeof ThreadLaunchInput>;

const launchThreadId = (session: string, clientRequestId: string | undefined): string => {
  if (clientRequestId === undefined) {
    return `mcp:launch:${randomUUID()}`;
  }
  const digest = createHash('sha256')
    .update(JSON.stringify([`client:${session}`, clientRequestId]))
    .digest('hex');
  return `mcp:launch:${digest}`;
};

const launchResult = (thread: FakeThread) => ({
  threadId: thread.threadId,
  link: `https://app.t3.codes/threads/${thread.environmentId}/${encodeURIComponent(thread.threadId)}`,
  projectId: thread.projectId,
  modelSelection: { instanceId: thread.instanceId, model: thread.model },
  runId: 'run-1',
  status: 'preparing',
});

const requireMode = (input: LaunchInput, ceiling: FakeAccess): void => {
  if (ceiling === 'read-only') {
    throw new FakeToolFailure('capability_denied', 'This session cannot start threads.');
  }
  if (input.runtimeMode !== undefined && isAbove(input.runtimeMode, ceiling)) {
    throw new FakeToolFailure(
      'runtime_mode_escalation_denied',
      `${input.runtimeMode} exceeds ${ceiling}.`,
    );
  }
};

const requireAttachments = (
  state: FakeT3State,
  input: LaunchInput,
  environment: FakeEnvironment,
): void => {
  const attachments = input.attachments ?? [];
  if (attachments.length > 0 && environment !== state.local) {
    throw new FakeToolFailure(
      'invalid_request',
      'A launch in a linked environment cannot carry attachments yet.',
    );
  }
  const missing = attachments.some(({ id }) => (state.uploads.get(id)?.bytes ?? null) === null);
  if (missing) {
    throw new FakeToolFailure(
      'invalid_request',
      'A new thread accepts only pending attachment uploads.',
    );
  }
};

const requireModel = (environment: FakeEnvironment, instanceId: string, model: string): void => {
  const provider = environment.providers.find(
    (candidate) => candidate.providerInstanceId === instanceId,
  );
  if (provider?.canRunChildTask !== true) {
    throw new FakeToolFailure('provider_unavailable', `Provider ${instanceId} is unavailable.`);
  }
  if (!provider.models.some(({ id }) => id === model)) {
    throw new FakeToolFailure('model_unavailable', `Model ${model} is unavailable.`);
  }
};

export const launchThread = (
  state: FakeT3State,
  session: FakeSession,
  environment: FakeEnvironment,
  input: LaunchInput,
) => {
  requireMode(input, lowerOf(session.access, environment.access));
  if (input.projectId === undefined) {
    throw new FakeToolFailure('target_required', 'Pass projectId or scratch.');
  }
  const threadId = launchThreadId(session.token, input.clientRequestId);
  const replayed = state.threads.find((thread) => thread.threadId === threadId);
  if (replayed !== undefined && replayed.projectId !== input.projectId) {
    throw new FakeToolFailure('invalid_request', 'A launch retry must use the original project.');
  }
  if (replayed !== undefined) {
    return launchResult(replayed);
  }
  if (!environment.projects.some(({ id }) => id === input.projectId)) {
    throw new FakeToolFailure('invalid_request', 'The project was not found.');
  }
  if (input.modelSelection === undefined) {
    throw new FakeToolFailure('invalid_request', 'The project has no default model.');
  }
  requireModel(environment, input.modelSelection.instanceId, input.modelSelection.model);
  requireAttachments(state, input, environment);
  const thread: FakeThread = {
    threadId,
    environmentId: environment.environmentId,
    projectId: input.projectId,
    title: input.title,
    message: input.message ?? null,
    instanceId: input.modelSelection.instanceId,
    model: input.modelSelection.model,
    runtimeMode: input.runtimeMode ?? null,
    interactionMode: input.interactionMode ?? null,
    workspaceStrategy: input.workspaceStrategy ?? null,
    attachments: input.attachments ?? [],
    clientRequestId: input.clientRequestId ?? null,
    session: session.token,
    archived: false,
    hiddenLookups: 0,
  };
  state.threads.push(thread);
  return launchResult(thread);
};
