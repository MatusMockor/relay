import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import type { z } from 'zod';
import { createProject } from './create-tool';
import { FakeInvalidArguments, FakeToolFailure } from './failure';
import { launchThread } from './launch-tool';
import { type FakeEnvironment, type FakeSession, type FakeThread, lowerOf } from './model';
import { listModels } from './model-listing';
import type { FakeT3State } from './state';
import {
  CapabilitiesInput,
  EnvironmentLinksInput,
  PrepareUploadInput,
  ProjectCreateInput,
  ProjectListInput,
  ThreadLaunchInput,
  ThreadListInput,
} from './tool-schemas';

const LINK_PROBE_MS = 3000;
const UPLOAD_TTL_MS = 10 * 60 * 1000;

const pageOf = <Row>(rows: Row[], cursor = 0, limit = 20) => {
  const end = cursor + limit;
  return { rows: rows.slice(cursor, end), nextCursor: end < rows.length ? end : null };
};

const threadRow = (thread: FakeThread) => ({
  threadId: thread.threadId,
  projectId: thread.projectId,
  title: thread.title,
  createdBy: 'agent',
  creationSource: 'mcp',
  status: 'running',
  latestRunId: 'run-1',
  providerInstanceId: thread.instanceId,
  model: thread.model,
  runtimeMode: thread.runtimeMode,
  interactionMode: thread.interactionMode,
  settled: false,
  itemCount: 1,
});

export class FakeT3Tools {
  constructor(
    private readonly state: FakeT3State,
    private readonly origin: () => string,
  ) {}

  call(tool: string, input: unknown, session: FakeSession): Promise<unknown> {
    if (tool === 't3_environment_links') {
      return this.withInput(EnvironmentLinksInput, input, () => this.environmentLinks());
    }
    if (tool === 't3_project_list') {
      return this.withInput(ProjectListInput, input, (query) => this.projectList(query));
    }
    if (tool === 't3_project_create') {
      return this.withInput(ProjectCreateInput, input, (project) =>
        this.projectCreate(project, session),
      );
    }
    if (tool === 'orchestrator_capabilities') {
      return this.withInput(CapabilitiesInput, input, (query) => this.capabilities(query, session));
    }
    if (tool === 't3_thread_launch') {
      return this.withInput(ThreadLaunchInput, input, (launch) => this.launch(launch, session));
    }
    if (tool === 't3_thread_list') {
      return this.withInput(ThreadListInput, input, (query) => this.threadList(query, session));
    }
    if (tool === 't3_attachment_prepare_upload') {
      return this.withInput(PrepareUploadInput, input, (query) =>
        Promise.resolve(this.prepareUpload(query, session)),
      );
    }
    return Promise.resolve(new FakeInvalidArguments(`Tool ${tool} not found`));
  }

  private withInput<Schema extends z.ZodType>(
    schema: Schema,
    input: unknown,
    run: (parsed: z.infer<Schema>) => Promise<unknown>,
  ): Promise<unknown> {
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      return Promise.resolve(new FakeInvalidArguments(parsed.error.message));
    }
    return run(parsed.data);
  }

  private async launch(input: z.infer<typeof ThreadLaunchInput>, session: FakeSession) {
    const environment = await this.reach(input.environmentId);
    if (environment instanceof FakeToolFailure) {
      return environment;
    }
    return launchThread(this.state, session, environment, input);
  }

  private async reach(
    environmentId: string | undefined,
  ): Promise<FakeEnvironment | FakeToolFailure> {
    const environment = this.state.environment(environmentId);
    if (environment === undefined) {
      return new FakeToolFailure(
        'invalid_request',
        `This environment is not linked to ${environmentId ?? ''}.`,
      );
    }
    await delay(environment.delayMs);
    await environment.gate;
    if (environment.status === 'expired') {
      return new FakeToolFailure('capability_denied', 'The link has expired.');
    }
    if (environment.status === 'unreachable') {
      return new FakeToolFailure(
        'orchestration_error',
        `${environment.label} did not answer. It may be offline or asleep, and the call did not run there.`,
      );
    }
    return environment;
  }

  private async environmentLinks() {
    const slowest = Math.max(0, ...this.state.linked.map(({ delayMs }) => delayMs));
    await delay(Math.min(slowest, LINK_PROBE_MS));
    return {
      environmentId: this.state.local.environmentId,
      links: this.state.linked.map(({ environmentId, label, status, access }) => ({
        environmentId,
        label,
        status,
        access,
        expiresAt: '2027-01-28T10:00:00.000Z',
        lastError: status === 'unreachable' ? `${label} did not answer.` : null,
      })),
      notListed: 'Link the machine in Settings.',
    };
  }

  private async projectList(input: z.infer<typeof ProjectListInput>) {
    const environment = await this.reach(input.environmentId);
    if (environment instanceof FakeToolFailure) {
      return environment;
    }
    const page = pageOf(environment.projects, input.cursor, input.limit);
    return { projects: page.rows, nextCursor: page.nextCursor };
  }

  private async projectCreate(input: z.infer<typeof ProjectCreateInput>, session: FakeSession) {
    const environment = await this.reach(input.environmentId);
    return environment instanceof FakeToolFailure
      ? environment
      : createProject(environment, session, input);
  }

  private async capabilities(input: z.infer<typeof CapabilitiesInput>, session: FakeSession) {
    const environment = await this.reach(input.environmentId);
    if (environment instanceof FakeToolFailure) {
      return environment;
    }
    const ceiling = lowerOf(session.access, environment.access);
    return {
      parentThreadId: null,
      inheritedProviderInstanceId: null,
      inheritedModel: null,
      runtimeMode: ceiling === 'read-only' ? 'approval-required' : ceiling,
      interactionMode: 'default',
      providers: environment.providers.map((provider) => listModels(provider, input.search)),
      features: { threadManagement: true, incrementalThreadRead: true },
    };
  }

  private async threadList(input: z.infer<typeof ThreadListInput>, session: FakeSession) {
    if (input.projectId === undefined && input.allProjects !== true) {
      return new FakeToolFailure('target_required', 'Pass projectId or allProjects.');
    }
    const environment = await this.reach(input.environmentId);
    if (environment instanceof FakeToolFailure) {
      return environment;
    }
    const matching = this.state.threads.filter(
      (thread) =>
        thread.environmentId === environment.environmentId &&
        thread.archived === (input.archived ?? false) &&
        (input.projectId === undefined || thread.projectId === input.projectId) &&
        (input.clientRequestId === undefined ||
          (thread.clientRequestId === input.clientRequestId && thread.session === session.token)),
    );
    const visible = matching.filter((thread) => thread.hiddenLookups === 0);
    for (const thread of matching.filter(({ hiddenLookups }) => hiddenLookups > 0)) {
      thread.hiddenLookups -= 1;
    }
    const page = pageOf(visible, input.cursor, input.limit);
    return {
      projectId: input.projectId ?? null,
      currentThreadId: null,
      threads: page.rows.map(threadRow),
      nextCursor: page.nextCursor,
      total: visible.length,
    };
  }

  private prepareUpload(input: z.infer<typeof PrepareUploadInput>, session: FakeSession) {
    if (session.access === 'read-only') {
      return new FakeToolFailure('capability_denied', 'This session cannot upload attachments.');
    }
    const attachmentId = `upload-${randomUUID()}`;
    const { name, mimeType, sizeBytes } = input.upload;
    this.state.uploads.set(attachmentId, { attachmentId, name, mimeType, sizeBytes, bytes: null });
    const relativeUrl = `/api/attachments/upload/${attachmentId}`;
    return {
      attachmentId,
      relativeUrl,
      uploadUrl: `${this.origin()}${relativeUrl}`,
      expiresAt: Date.now() + UPLOAD_TTL_MS,
    };
  }
}
