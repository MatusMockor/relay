import { type HermesWorkRef, NO_WORK_FACTS } from '@relay/shared/domain';
import { titleOf } from '../../core/text';
import type { SourceWorkDetail } from '../../work/agent-work-source';
import { conversationItems, endsInterrupted } from './conversation-items';
import { outcomeOf } from './conversation-outcome';
import { EntryFeed } from './entry-feed';
import { type QueueFacts, replyKeyOf, replyNoticeOf } from './held-queue';
import type { HermesEvent, HermesIncoming } from './hermes-work-frames';
import {
  HermesSessionInfoSchema,
  type HermesSnapshot,
  type HermesTranscript,
  type HermesWorkSession,
} from './hermes-work-schemas';
import { InputBook } from './input-book';
import { LiveTurn } from './live-turn';
import { ownPreview } from './own-message';
import { replyOf } from './reply-rule';
import { RequestBook } from './request-book';
import { momentOf } from './row-items';
import { ToolFailures } from './tool-failures';
import { TranscriptWindow } from './transcript-window';
import type { WorkItem } from './work-items';
import { outputsOf } from './work-outputs';

const RUNNING: ReadonlyMap<string, boolean> = new Map([
  ['working', true],
  ['waiting', true],
  ['idle', false],
]);

export type ConversationEffect = 'none' | 'refresh' | 'attach';

export class ConversationState {
  generation: number | null = null;
  isRunning = false;
  isJoined = false;
  isReadOnly = false;
  place: string | null = null;
  readonly window = new TranscriptWindow();
  readonly turn = new LiveTurn();
  readonly requests = new RequestBook();
  private readonly inputs = new InputBook();
  private readonly failures = new ToolFailures();
  private readonly feed = new EntryFeed();
  private session: HermesWorkSession | null = null;
  private title: string | null = null;
  private source: string | null = null;
  private startedAt: string | null = null;
  private touchedAt: string | null = null;
  private isHeld = false;
  private error: WorkItem | null = null;
  private settling: readonly WorkItem[] = [];
  private completions = 0;

  constructor(
    private readonly ref: HermesWorkRef,
    private readonly now: () => Date,
  ) {}

  describe(session: HermesWorkSession | null): void {
    this.session = session ?? this.session;
    this.title = session?.title?.trim() || this.title;
    this.source = session?.source ?? this.source;
    this.startedAt = momentOf(session?.started_at) ?? this.startedAt;
  }

  attach(snapshot: HermesSnapshot): void {
    this.isJoined = true;
    this.isRunning = snapshot.running;
    this.generation = snapshot.execution_generation;
    this.isHeld = snapshot.queue_held === true;
    this.title = snapshot.info?.title?.trim() || this.title;
    this.source = snapshot.info?.source ?? this.source;
    this.startedAt = momentOf(snapshot.info?.started_at) ?? this.startedAt;
    this.inputs.list(snapshot.pending, this.moment());
    this.requests.replace(snapshot);
  }

  observe(status: string | null): void {
    this.isJoined = true;
    this.isRunning = RUNNING.get(status ?? '') ?? this.isRunning;
    this.requests.observe(status);
  }

  restart(): void {
    this.generation = null;
    this.requests.clear();
    this.turn.begin('');
  }

  forgetQueue(): void {
    this.isHeld = false;
    this.inputs.clear();
  }

  detach(): void {
    this.isJoined = false;
    this.isRunning = false;
    this.forgetQueue();
    this.restart();
  }

  mark(): number {
    return this.completions;
  }

  accept(page: HermesTranscript, mark: number): void {
    this.window.accept(page, this.inputs.ids);
    if (mark !== this.completions) {
      return;
    }
    this.settling = [];
    this.inputs.dropUnlisted();
    if (this.isReplaced()) {
      this.turn.clear();
      return;
    }
    this.turn.release(this.window.items);
  }

  receive(incoming: HermesIncoming): ConversationEffect {
    if (incoming.kind === 'ask') {
      this.requests.add(incoming.ask);
      return 'none';
    }
    return this.follow(incoming.event);
  }

  follow(event: HermesEvent): ConversationEffect {
    const { type } = event;
    if (type === 'session.replay_gap') {
      return 'attach';
    }
    const payload = event.payload ?? {};
    this.generation = event.execution_generation ?? this.generation;
    if (type === 'message.start') {
      this.settle();
    }
    this.turn.apply(event, this.moment());
    this.failures.note(event);
    this.requests.apply(type, payload);
    if (type === 'session.info') {
      return this.inform(payload);
    }
    if (type === 'session.title' && typeof payload.title === 'string') {
      this.title = payload.title.trim() || this.title;
      return 'none';
    }
    if (type === 'message.start') {
      this.isRunning = true;
      this.error = null;
    }
    if (type === 'message.complete') {
      this.completions += 1;
      this.isRunning = false;
    }
    if (type === 'error') {
      this.fail(payload);
    }
    if (type.startsWith('message.') || type.startsWith('tool.')) {
      this.touchedAt = this.moment();
    }
    return type === 'message.complete' || this.turn.isLong ? 'refresh' : 'none';
  }

  detail(): SourceWorkDetail {
    const requests = this.requests.open().map(({ view }) => view);
    const working = this.isRunning || (this.inputs.hasQueued && !this.isHeld);
    const items = this.items();
    const entries = this.feed.read(items);
    const queue: QueueFacts = { pending: this.inputs.listed, isHeld: this.isHeld };
    const reply = replyOf({
      isReadOnly: this.isReadOnly,
      source: this.source,
      isRunning: this.isRunning,
    });
    return {
      ...NO_WORK_FACTS,
      ref: this.ref,
      title: titleOf(this.title, ownPreview(this.session?.preview)),
      ...outcomeOf({
        needsMe: requests.length > 0,
        working,
        hasError: this.error !== null,
        turn: this.turn,
        rows: this.window.rows,
        hasEarlier: this.window.hasEarlier,
      }),
      place: this.place,
      code: null,
      priority: null,
      startedAt: this.startedAt ?? this.firstRowAt(),
      updatedAt: this.updatedAt(),
      agent: null,
      entries,
      hasEarlier: this.window.hasEarlier && entries.length > 0,
      requests,
      working,
      stopKey: this.stopKey(),
      reply,
      replyKey: replyKeyOf(queue),
      replyNotice: replyNoticeOf(queue),
      acceptsFiles: reply.allowed,
      outputs: outputsOf(items, !this.window.hasEarlier),
    };
  }

  private stopKey(): string | null {
    return this.isJoined && this.isRunning && this.generation !== null
      ? String(this.generation)
      : null;
  }

  private items(): WorkItem[] {
    const items = conversationItems({
      window: this.window,
      isHeld: this.isHeld,
      settling: this.settling,
      inputs: this.inputs,
      turn: this.turn,
      failures: this.failures,
    });
    return this.error === null || this.hasFailedRow() ? items : [...items, this.error];
  }

  private isReplaced(): boolean {
    const { outcome, isSaved } = this.turn;
    if (outcome === null) {
      return !this.isRunning;
    }
    return isSaved && (outcome === 'complete' || endsInterrupted(this.window.rows));
  }

  private settle(): void {
    if (this.turn.outcome === null || this.turn.isEmpty) {
      return;
    }
    this.settling = [...this.settling, ...this.inputs.takeUnlisted(), ...this.turn.items()];
  }

  private inform(payload: Readonly<Record<string, unknown>>): ConversationEffect {
    const { data } = HermesSessionInfoSchema.safeParse(payload);
    if (data === undefined) {
      return 'none';
    }
    this.isRunning = data.running ?? this.isRunning;
    this.isHeld = data.queue_held ?? this.isHeld;
    this.title = data.title?.trim() || this.title;
    const hasLost = data.pending ? this.inputs.list(data.pending, this.moment()) : false;
    return hasLost ? 'refresh' : 'none';
  }

  private fail(payload: Readonly<Record<string, unknown>>): void {
    this.error = {
      kind: 'note',
      id: `error:${this.moment()}`,
      at: this.moment(),
      label: 'Hermes prácu nedokončil',
      detail: typeof payload.message === 'string' ? payload.message.slice(0, 20_000) : null,
      failed: true,
    };
  }

  private hasFailedRow(): boolean {
    return this.window.rows.at(-1)?.display_kind === 'failed_turn';
  }

  private updatedAt(): string {
    const moments = [
      this.touchedAt,
      momentOf(this.window.rows.findLast(({ timestamp }) => timestamp)?.timestamp),
      momentOf(this.session?.last_active_at),
      this.startedAt,
    ].filter((moment) => moment !== null);
    return moments.sort().at(-1) ?? this.moment();
  }

  private firstRowAt(): string | null {
    return !this.window.hasEarlier ? momentOf(this.window.rows[0]?.timestamp) : null;
  }

  private moment(): string {
    return this.now().toISOString();
  }
}
