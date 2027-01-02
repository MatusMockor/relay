import type { AgentWorkProblem, HermesWorkRef } from '@relay/shared/domain';
import { AgentSourceError } from '../../core/agent-source-error';
import { AgentWorkError } from '../../work/agent-work-error';
import type { AgentWorkListener } from '../../work/agent-work-source';
import { ConversationLink } from './conversation-link';
import { type ConversationEffect, ConversationState } from './conversation-state';
import { DetailPublisher } from './detail-publisher';
import type { EventPosition } from './hermes-attachment';
import type { HermesConnector } from './hermes-connector';
import { readProfiles } from './hermes-profiles';
import { TranscriptReader, type TranscriptSources } from './transcript-reader';
import { WakeUp } from './wake-up';

export interface WatchTiming {
  readonly followMs: number;
  readonly idleMs: number;
  readonly attachedMs: number;
  readonly retryMs: readonly number[];
}

export const DEFAULT_WATCH_TIMING: WatchTiming = {
  followMs: 1_000,
  idleMs: 5_000,
  attachedMs: 30_000,
  retryMs: [500, 1_000, 2_000, 5_000, 10_000, 30_000],
};

const problemOf = (error: unknown): AgentWorkProblem => {
  if (error instanceof AgentWorkError && error.reason === 'notFound') {
    return { code: 'notFound', message: error.message };
  }
  if (error instanceof AgentSourceError) {
    return { code: error.status, message: error.message };
  }
  return { code: 'offline', message: 'Pri čítaní z Hermes nastala neočakávaná chyba.' };
};

export class ConversationWatch {
  readonly state: ConversationState;
  private readonly reader: TranscriptReader;
  private readonly wake = new WakeUp();
  private readonly publisher: DetailPublisher;
  private readonly listener: AgentWorkListener;
  private position: EventPosition | null = null;
  private effect: ConversationEffect = 'none';
  private problem: AgentWorkProblem['code'] | null = null;
  private failures = 0;
  private isPoked = false;
  private isEngaged = false;
  private pulls = 0;

  constructor(
    private readonly connector: HermesConnector,
    private readonly ref: HermesWorkRef,
    listener: AgentWorkListener,
    private readonly signal: AbortSignal,
    private readonly timing: WatchTiming,
    sources: TranscriptSources,
  ) {
    this.state = new ConversationState(ref, sources.now);
    this.reader = new TranscriptReader(ref, sources, signal);
    this.listener = (event) => {
      if (!signal.aborted) {
        listener(event);
      }
    };
    this.publisher = new DetailPublisher(() => this.state.detail(), this.listener);
  }

  async run(): Promise<void> {
    while (!this.isOver()) {
      const error = await this.serve().then(
        () => null,
        (reason: unknown) => reason,
      );
      if (this.isOver() || error === null) {
        break;
      }
      if (this.report(problemOf(error)) === 'notFound') {
        break;
      }
      await this.rest();
    }
    this.publisher.cancel();
  }

  private isOver(): boolean {
    return this.signal.aborted;
  }

  engage(): void {
    this.isEngaged = true;
    this.poke();
  }

  poke(): void {
    this.isPoked = true;
    this.wake.raise();
  }

  markReadOnly(): void {
    this.state.isReadOnly = true;
    this.publisher.schedule();
  }

  private async serve(): Promise<void> {
    const { signal } = this;
    const socket = await this.connector.open(signal);
    void socket.closed.then(() => {
      this.wake.raise();
    });
    const link = new ConversationLink(
      socket,
      this.ref,
      this.state,
      this.position,
      () => this.isEngaged,
      (effect) => {
        this.onEffect(effect);
      },
      this.reader,
    );
    const abandon = () => {
      void link.leave();
    };
    signal.addEventListener('abort', abandon, { once: true });
    try {
      this.effect = 'none';
      await link.open();
      this.state.place ??= await this.placeOf(socket);
      this.recover();
      while (!this.isOver()) {
        await this.wake.wait(this.restOf(link));
        if (!socket.isOpen) {
          throw socket.closingError();
        }
        if (!this.isOver()) {
          await this.update(link);
        }
      }
    } finally {
      signal.removeEventListener('abort', abandon);
      this.position = link.reached;
      await link.leave();
    }
  }

  private async update(link: ConversationLink): Promise<void> {
    const { effect, isPoked } = this;
    this.effect = 'none';
    this.isPoked = false;
    if (effect === 'attach' || link.mustAttach) {
      await link.rejoin();
    }
    if (effect === 'refresh') {
      await link.refresh();
    }
    if (effect === 'none' || isPoked) {
      await this.compare(link, isPoked);
    }
    this.publisher.publish();
  }

  private async compare(link: ConversationLink, isPoked: boolean): Promise<void> {
    const { followMs, idleMs } = this.timing;
    this.pulls += 1;
    if (!isPoked && link.pace === 'following' && this.pulls * followMs < idleMs) {
      await link.pull();
      return;
    }
    this.pulls = 0;
    await link.check();
  }

  private restOf({ pace }: ConversationLink): number {
    const { attachedMs, followMs, idleMs } = this.timing;
    return { attached: attachedMs, following: followMs, resting: idleMs }[pace];
  }

  private onEffect(effect: ConversationEffect): void {
    this.publisher.schedule();
    if (effect === 'none') {
      return;
    }
    this.effect = this.effect === 'attach' ? 'attach' : effect;
    this.wake.raise();
  }

  private placeOf(socket: Parameters<typeof readProfiles>[0]): Promise<string> {
    return readProfiles(socket).then(
      (profiles) =>
        profiles.find(({ profile }) => profile === this.ref.profile)?.label ?? this.ref.profile,
      () => this.ref.profile,
    );
  }

  private recover(): void {
    this.failures = 0;
    if (this.problem !== null) {
      this.problem = null;
      this.publisher.forget();
      this.listener({ type: 'recovered' });
    }
    this.publisher.publish();
  }

  private report(problem: AgentWorkProblem): AgentWorkProblem['code'] {
    this.publisher.cancel();
    if (this.problem !== problem.code) {
      this.problem = problem.code;
      this.listener({ type: 'problem', problem });
    }
    return problem.code;
  }

  private async rest(): Promise<void> {
    const { signal, timing } = this;
    const { retryMs } = timing;
    const delay = retryMs[Math.min(this.failures, retryMs.length - 1)] ?? 0;
    this.failures += 1;
    await new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', finish);
        resolve();
      };
      const timer = setTimeout(finish, delay);
      signal.addEventListener('abort', finish, { once: true });
      if (signal.aborted) {
        finish();
      }
    });
  }
}
