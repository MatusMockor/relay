import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import type {
  AgentLauncher,
  LaunchOutcome,
  LaunchRecord,
  LaunchRecordRepository,
  LaunchRequest,
  SourceKind,
} from '../contract';
import type {
  Clock,
  Delay,
  ImageAttachments,
  SessionSource,
  T3Client,
  T3LaunchInput,
} from '../ports';
import { buildLaunchPrompt } from '../prompt/launch-prompt';
import { buildLaunchTitle } from '../prompt/launch-title';
import { DEFAULT_REPLY_STYLES } from '../prompt/reply-styles';
import { visibleMessages } from '../prompt/source-block';
import { failedLaunch, mayHaveRun, toFailedLaunch } from './launch-failure';
import { LaunchPreflight, type LaunchTarget } from './launch-preflight';
import { LostLaunchFinder } from './lost-launch-finder';
import { threadUrl } from './thread-url';

export interface LaunchServiceOptions {
  client: T3Client;
  sessions: SessionSource;
  records: LaunchRecordRepository;
  images: ImageAttachments;
  clock: Clock;
  replyStyles?: Partial<Record<SourceKind, string>>;
  delay?: Delay;
  lookupWaitsMs?: readonly number[];
}

const DEFAULT_LOOKUP_WAITS_MS = [0, 1000, 2000, 4000];

const UNCERTAIN = failedLaunch(
  'uncertain',
  'Neviem potvrdiť, či vlákno vzniklo. Pozri zoznam vlákien v T3 Code. Ak tam nie je, vyber správu znova.',
);

const defaultDelay: Delay = async (milliseconds) => {
  await wait(milliseconds);
};

export class LaunchService implements AgentLauncher {
  private readonly preflight: LaunchPreflight;
  private readonly lostLaunches: LostLaunchFinder;
  private readonly running = new Map<string, Promise<LaunchOutcome>>();

  constructor(private readonly options: LaunchServiceOptions) {
    this.preflight = new LaunchPreflight(options.client, options.sessions);
    this.lostLaunches = new LostLaunchFinder(
      options.client,
      options.delay ?? defaultDelay,
      options.lookupWaitsMs ?? DEFAULT_LOOKUP_WAITS_MS,
    );
  }

  launch(request: LaunchRequest): Promise<LaunchOutcome> {
    const running = this.running.get(request.requestKey);
    if (running !== undefined) {
      return running;
    }
    const launching = this.launchOnce(request).finally(() => {
      this.running.delete(request.requestKey);
    });
    this.running.set(request.requestKey, launching);
    return launching;
  }

  private async launchOnce(request: LaunchRequest): Promise<LaunchOutcome> {
    const known = await this.options.records.find(request.requestKey);
    if (known?.outcome.status === 'started') {
      return known.outcome;
    }
    if (known?.outcome.reason === 'uncertain') {
      return this.settle(known);
    }
    return this.startNew(request);
  }

  private async startNew(request: LaunchRequest): Promise<LaunchOutcome> {
    const record: LaunchRecord = {
      requestKey: request.requestKey,
      container: request.container,
      choice: request.choice,
      outcome: UNCERTAIN,
      createdAt: this.options.clock.now().toISOString(),
    };
    try {
      const input = await this.prepare(request);
      await this.options.records.save(record);
      return await this.send(record, input);
    } catch (error) {
      const failed = toFailedLaunch(error);
      if (failed === null) {
        throw error;
      }
      return this.finish(record, failed);
    }
  }

  private async prepare(request: LaunchRequest): Promise<T3LaunchInput> {
    const { choice, container, messages } = request;
    const target = await this.preflight.check(choice);
    const images = await this.options.images.attach(container.kind, visibleMessages(messages), {
      canUpload: target.remoteEnvironmentId === undefined,
    });
    const styles = { ...DEFAULT_REPLY_STYLES, ...this.options.replyStyles };
    return {
      ...this.targetOf(target),
      projectId: choice.projectId,
      title: buildLaunchTitle(request),
      message: buildLaunchPrompt({
        request,
        projectTitle: target.projectTitle,
        boundaryId: randomBytes(12).toString('hex'),
        replyStyle: styles[container.kind],
        missingAttachments: images.missing,
      }),
      modelSelection: { instanceId: choice.instanceId, model: choice.model },
      runtimeMode: target.plan.runtimeMode,
      interactionMode: target.plan.interactionMode,
      workspaceStrategy: target.plan.workspaceStrategy,
      clientRequestId: request.requestKey,
      ...(images.attachments.length === 0 ? {} : { attachments: images.attachments }),
    };
  }

  private targetOf(target: LaunchTarget): Pick<T3LaunchInput, 'environmentId'> {
    if (target.remoteEnvironmentId === undefined) {
      return {};
    }
    return { environmentId: target.remoteEnvironmentId };
  }

  private async send(record: LaunchRecord, input: T3LaunchInput): Promise<LaunchOutcome> {
    const threadId = await this.launchThread(input);
    if (threadId === null) {
      return this.settle(record);
    }
    return this.finish(record, this.started(record, threadId));
  }

  private async launchThread(input: T3LaunchInput): Promise<string | null> {
    try {
      const launched = await this.options.client.launch(input);
      return launched.threadId;
    } catch (error) {
      if (mayHaveRun(error)) {
        return null;
      }
      throw error;
    }
  }

  private async settle(record: LaunchRecord): Promise<LaunchOutcome> {
    try {
      const session = await this.options.sessions.current();
      const { environmentId } = record.choice;
      const remote = environmentId === session.environmentId ? undefined : environmentId;
      const thread = await this.lostLaunches.find(remote, record.requestKey);
      if (thread === null) {
        return UNCERTAIN;
      }
      return await this.finish(record, this.started(record, thread.threadId));
    } catch (error) {
      const failed = toFailedLaunch(error);
      if (failed === null) {
        throw error;
      }
      return failed;
    }
  }

  private started(record: LaunchRecord, threadId: string): LaunchOutcome {
    const { environmentId } = record.choice;
    return {
      status: 'started',
      environmentId,
      threadId,
      url: threadUrl(environmentId, threadId),
    };
  }

  private async finish(record: LaunchRecord, outcome: LaunchOutcome): Promise<LaunchOutcome> {
    await this.options.records.save({ ...record, outcome });
    return outcome;
  }
}
