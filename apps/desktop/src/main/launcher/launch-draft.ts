import {
  type AgentLauncher,
  createRequestKey,
  type LaunchChoice,
  type LaunchOutcome,
  type LaunchRequest,
} from '@relay/agent-launch';
import type { LaunchSource } from './source/launch-source';
import { limitMessages, omissionNote } from './source/limit-messages';

const UNCONFIRMED: LaunchOutcome = {
  status: 'failed',
  reason: 'uncertain',
  detail: 'Nepodarilo sa potvrdiť, či vlákno vzniklo.',
};

const isUncertain = (outcome: LaunchOutcome): boolean =>
  outcome.status === 'failed' && outcome.reason === 'uncertain';

export interface DraftLaunch {
  readonly request: LaunchRequest;
  readonly outcome: LaunchOutcome;
}

export class LaunchDraft {
  readonly messages: LaunchRequest['messages'];
  readonly omitted: number;
  private locked: LaunchRequest | null = null;
  private running: Promise<DraftLaunch> | null = null;

  constructor(
    readonly id: string,
    readonly source: LaunchSource,
  ) {
    const { messages, omitted } = limitMessages(source.messages);
    this.messages = messages;
    this.omitted = omitted;
  }

  get choiceLocked(): boolean {
    return this.locked !== null;
  }

  launch(
    launcher: AgentLauncher,
    choice: LaunchChoice,
    onCrash: (error: unknown) => void,
  ): Promise<DraftLaunch> {
    this.running ??= this.run(launcher, this.locked ?? this.requestFor(choice), onCrash).finally(
      () => {
        this.running = null;
      },
    );
    return this.running;
  }

  private async run(
    launcher: AgentLauncher,
    request: LaunchRequest,
    onCrash: (error: unknown) => void,
  ): Promise<DraftLaunch> {
    const outcome = await launcher.launch(request).catch((error: unknown) => {
      onCrash(error);
      return UNCONFIRMED;
    });
    if (outcome.status === 'started' || isUncertain(outcome)) {
      this.locked = request;
    }
    return { request, outcome };
  }

  private requestFor(choice: LaunchChoice): LaunchRequest {
    const { container } = this.source;
    return {
      requestKey: createRequestKey({
        kind: container.kind,
        messageIds: this.messages.map(({ id }) => id),
        action: choice.action,
        draftId: this.id,
      }),
      container,
      messages: this.messages,
      choice,
      note: omissionNote(this.omitted),
    };
  }
}
