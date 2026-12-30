import { createHash, randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { FakeToolFailure } from './failure';
import { type FakeAccess, type FakeEnvironment, isAbove, lowerOf } from './model';
import type { FakeProject, FakeSession, FakeThread } from './model';
import { offersModel } from './model-listing';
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

const refuseMode = (input: LaunchInput, ceiling: FakeAccess): FakeToolFailure | null => {
  if (ceiling === 'read-only') {
    return new FakeToolFailure('capability_denied', 'This session cannot start threads.');
  }
  if (input.runtimeMode !== undefined && isAbove(input.runtimeMode, ceiling)) {
    return new FakeToolFailure(
      'runtime_mode_escalation_denied',
      `${input.runtimeMode} exceeds ${ceiling}.`,
    );
  }
  return null;
};

const refuseAttachments = (
  state: FakeT3State,
  input: LaunchInput,
  environment: FakeEnvironment,
): FakeToolFailure | null => {
  const attachments = input.attachments ?? [];
  if (attachments.length > 0 && environment !== state.local) {
    return new FakeToolFailure(
      'invalid_request',
      'A launch in a linked environment cannot carry attachments yet.',
    );
  }
  const missing = attachments.some(({ id }) => (state.uploads.get(id)?.bytes ?? null) === null);
  if (missing) {
    return new FakeToolFailure(
      'invalid_request',
      'A new thread accepts only pending attachment uploads.',
    );
  }
  return null;
};

const refuseModel = (
  environment: FakeEnvironment,
  instanceId: string,
  model: string,
): FakeToolFailure | null => {
  const provider = environment.providers.find(
    (candidate) => candidate.providerInstanceId === instanceId,
  );
  if (provider?.canRunChildTask !== true) {
    return new FakeToolFailure('provider_unavailable', `Provider ${instanceId} is unavailable.`);
  }
  if (!offersModel(provider, model)) {
    return new FakeToolFailure('model_unavailable', `Model ${model} is unavailable.`);
  }
  return null;
};

const refuseRepositories = (
  project: FakeProject,
  { workspaceStrategy }: LaunchInput,
): FakeToolFailure | null => {
  const repositories =
    workspaceStrategy?.type === 'worktree' ? (workspaceStrategy.repositories ?? []) : [];
  const tracked = (project.trackedFolders ?? []).map(({ path }) => path);
  return repositories.every(({ path }) => tracked.includes(path))
    ? null
    : new FakeToolFailure('invalid_request', 'The repository is not tracked by the project.');
};

export const launchThread = (
  state: FakeT3State,
  session: FakeSession,
  environment: FakeEnvironment,
  input: LaunchInput,
) => {
  const modeRefusal = refuseMode(input, lowerOf(session.access, environment.access));
  if (modeRefusal !== null) {
    return modeRefusal;
  }
  if (input.projectId === undefined) {
    return new FakeToolFailure('target_required', 'Pass projectId or scratch.');
  }
  const threadId = launchThreadId(session.token, input.clientRequestId);
  const replayed = state.threads.find((thread) => thread.threadId === threadId);
  if (replayed !== undefined && replayed.projectId !== input.projectId) {
    return new FakeToolFailure('invalid_request', 'A launch retry must use the original project.');
  }
  if (replayed !== undefined) {
    return launchResult(replayed);
  }
  const project = environment.projects.find(({ id }) => id === input.projectId);
  if (project === undefined) {
    return new FakeToolFailure('invalid_request', 'The project was not found.');
  }
  if (input.modelSelection === undefined) {
    return new FakeToolFailure('invalid_request', 'The project has no default model.');
  }
  const { instanceId, model } = input.modelSelection;
  const refusal =
    refuseModel(environment, instanceId, model) ??
    refuseRepositories(project, input) ??
    refuseAttachments(state, input, environment);
  if (refusal !== null) {
    return refusal;
  }
  const thread: FakeThread = {
    threadId,
    environmentId: environment.environmentId,
    projectId: input.projectId,
    title: input.title,
    message: input.message ?? null,
    instanceId,
    model,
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
