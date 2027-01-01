import {
  type AgentLauncher,
  createRequestKey,
  type EarlierLaunches,
  type FailedLaunch,
  type LaunchChoice,
  type LaunchContinuer,
  type LaunchOutcome,
  type LaunchReconciler,
  type LaunchRepeatRisk,
  type LaunchRequest,
} from '@relay/agent-launch';
import type { LaunchSource } from './source/launch-source';
import { limitMessages, omissionNote } from './source/limit-messages';

const UNCONFIRMED: FailedLaunch = {
  status: 'failed',
  reason: 'uncertain',
  detail: 'Nepodarilo sa potvrdiť, či vlákno vzniklo.',
};

const isUncertain = (outcome: LaunchOutcome): boolean =>
  outcome.status === 'failed' && outcome.reason === 'uncertain';

const isOwnStart = (outcome: LaunchOutcome): boolean =>
  outcome.status === 'started' && outcome.isEarlier !== true;

type CrashListener = (error: unknown) => void;

export interface StartInput {
  readonly choice: LaunchChoice;
  readonly remember: boolean;
  readonly repeat: boolean;
}

export class LaunchDraft {
  readonly messages: LaunchRequest['messages'];
  readonly omitted: number;
  private attempt = 1;
  private launched: Promise<LaunchOutcome> | null = null;

  constructor(
    readonly id: string,
    readonly source: LaunchSource,
  ) {
    const { messages, omitted } = limitMessages(source.messages);
    this.messages = messages;
    this.omitted = omitted;
  }

  async reconcile(launcher: LaunchReconciler, onCrash: CrashListener): Promise<EarlierLaunches> {
    try {
      return await launcher.reconcile({
        container: this.source.container,
        messages: this.messages,
      });
    } catch (error) {
      onCrash(error);
      return { started: null, unsettled: UNCONFIRMED };
    }
  }

  async continueLaunch(
    launcher: LaunchContinuer,
    acceptedRisk: LaunchRepeatRisk,
    onCrash: CrashListener,
  ): Promise<LaunchOutcome> {
    try {
      return await launcher.continueLaunch({
        acceptedRisk,
        container: this.source.container,
        messages: this.messages,
        note: omissionNote(this.omitted),
      });
    } catch (error) {
      onCrash(error);
      return UNCONFIRMED;
    }
  }

  launch(
    launcher: AgentLauncher,
    input: StartInput,
    onCrash: CrashListener,
  ): Promise<LaunchOutcome> {
    this.launched ??= this.run(launcher, this.requestFor(input), onCrash);
    return this.launched;
  }

  private async run(
    launcher: AgentLauncher,
    request: LaunchRequest,
    onCrash: CrashListener,
  ): Promise<LaunchOutcome> {
    const outcome = await launcher.launch(request).catch((error: unknown) => {
      onCrash(error);
      return UNCONFIRMED;
    });
    if (isUncertain(outcome)) {
      this.attempt += 1;
    }
    if (!isOwnStart(outcome)) {
      this.launched = null;
    }
    return outcome;
  }

  private requestFor({ choice, remember, repeat }: StartInput): LaunchRequest {
    const { container } = this.source;
    return {
      requestKey: createRequestKey({
        kind: container.kind,
        messageIds: this.messages.map(({ id }) => id),
        action: choice.action,
        draftId: `${this.id}:${String(this.attempt)}`,
      }),
      container,
      messages: this.messages,
      choice,
      note: omissionNote(this.omitted),
      remember,
      ...(repeat ? { repeat } : {}),
    };
  }
}
