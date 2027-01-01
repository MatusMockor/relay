import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { KeyedTurns } from '../concurrency';
import { workspaceFor } from '../access/action-plan';
import type {
  AgentLauncher,
  EarlierLaunches,
  LaunchContinuation,
  LaunchContinuer,
  LaunchOutcome,
  LaunchReconciler,
  LaunchRecord,
  LaunchRecordRepository,
  LaunchRequest,
  LaunchSource,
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
import { LaunchSettlement, outcomeOf, startedOutcome, UNCERTAIN } from './launch-settlement';
import { LostLaunchFinder } from './lost-launch-finder';
import { repeatRiskOf, signInKeyOf } from './repeat-risk';
import { createSourceFingerprint } from './source-fingerprint';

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

const NOTHING_TO_CONTINUE = failedLaunch('unavailable', 'Predchádzajúce spustenie sa nenašlo.');

const defaultDelay: Delay = async (milliseconds) => {
  await wait(milliseconds);
};

export class LaunchService implements AgentLauncher, LaunchContinuer, LaunchReconciler {
  private readonly preflight: LaunchPreflight;
  private readonly settlement: LaunchSettlement;
  private readonly running = new Map<string, Promise<LaunchOutcome>>();
  private readonly sources = new KeyedTurns();

  constructor(private readonly options: LaunchServiceOptions) {
    this.preflight = new LaunchPreflight(options.client, options.sessions);
    this.settlement = new LaunchSettlement(
      options.records,
      options.sessions,
      new LostLaunchFinder(
        options.client,
        options.delay ?? defaultDelay,
        options.lookupWaitsMs ?? DEFAULT_LOOKUP_WAITS_MS,
      ),
    );
  }

  launch(request: LaunchRequest): Promise<LaunchOutcome> {
    const running = this.running.get(request.requestKey);
    if (running !== undefined) {
      return running;
    }
    const launching = this.sources
      .take(createSourceFingerprint(request), () => this.launchOnce(request))
      .finally(() => {
        this.running.delete(request.requestKey);
      });
    this.running.set(request.requestKey, launching);
    return launching;
  }

  continueLaunch(launch: LaunchContinuation): Promise<LaunchOutcome> {
    return this.sources.take(createSourceFingerprint(launch), () => this.continueOnce(launch));
  }

  reconcile(source: LaunchSource): Promise<EarlierLaunches> {
    return this.settlement.reconcile(source);
  }

  complete(requestKey: string): Promise<void> {
    return this.settlement.complete(requestKey);
  }

  private async launchOnce(request: LaunchRequest): Promise<LaunchOutcome> {
    const known = await this.options.records.find(request.requestKey);
    if (known?.outcome.status === 'started') {
      return outcomeOf(known);
    }
    if (known?.outcome.reason === 'uncertain') {
      return this.settlement.settle(known);
    }
    if (request.repeat === true) {
      return this.startNew(request);
    }
    const { started, unsettled } = await this.reconcile(request);
    return unsettled ?? started ?? this.startNew(request);
  }

  private async continueOnce({
    acceptedRisk,
    ...launch
  }: LaunchContinuation): Promise<LaunchOutcome> {
    const record = await this.settlement.lastUncertain(launch);
    if (record === null) {
      const { started } = await this.reconcile(launch);
      return started ?? NOTHING_TO_CONTINUE;
    }
    const { choice, requestKey } = record;
    try {
      const input = await this.prepare({ ...launch, choice, requestKey });
      const repeatRisk = repeatRiskOf(record, await this.options.sessions.current());
      if (repeatRisk !== 'none' && repeatRisk !== acceptedRisk) {
        return { ...UNCERTAIN, repeatRisk, mayHaveStarted: true };
      }
      return await this.send(record, input);
    } catch (error) {
      const failed = toFailedLaunch(error);
      if (failed === null) {
        throw error;
      }
      return { ...failed, mayHaveStarted: true };
    }
  }

  private async startNew(request: LaunchRequest): Promise<LaunchOutcome> {
    const draft: LaunchRecord = {
      requestKey: request.requestKey,
      sourceFingerprint: createSourceFingerprint(request),
      container: request.container,
      choice: request.choice,
      remember: request.remember ?? false,
      outcome: UNCERTAIN,
      isFollowUpPending: false,
      createdAt: this.options.clock.now().toISOString(),
    };
    try {
      const input = await this.prepare(request);
      const signInKey = signInKeyOf(await this.options.sessions.current());
      const record = { ...draft, signInKey };
      await this.options.records.save(record);
      return await this.send(record, input);
    } catch (error) {
      const failed = toFailedLaunch(error);
      if (failed === null) {
        throw error;
      }
      return this.settlement.finish(draft, failed);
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
        folder: target.folder,
        boundaryId: randomBytes(12).toString('hex'),
        replyStyle: styles[container.kind],
        missingAttachments: images.missing,
      }),
      modelSelection: { instanceId: choice.instanceId, model: choice.model },
      runtimeMode: target.plan.runtimeMode,
      interactionMode: target.plan.interactionMode,
      workspaceStrategy: workspaceFor(target.plan, target.folder),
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
      return this.settlement.settle(record);
    }
    return this.settlement.finish(record, startedOutcome(record, threadId));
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
}
