import type { HermesWorkRef } from '@relay/shared/domain';
import type { ConversationEffect, ConversationState } from './conversation-state';
import {
  attachQuietly,
  detachConversation,
  type EventPosition,
  eventsSince,
  lookBack,
  type HermesPlace,
  locate,
} from './hermes-attachment';
import { isRefusal } from './hermes-work-errors';
import type { HermesIncoming } from './hermes-work-frames';
import type { HermesSnapshot } from './hermes-work-schemas';
import type { HermesWorkSocket } from './hermes-work-socket';
import type { TranscriptReader } from './transcript-reader';

const DETACH_TIMEOUT_MS = 1_500;

export type LinkPace = 'attached' | 'following' | 'resting';

const goneAsNull = (error: unknown): null => {
  if (isRefusal(error, 'not_found')) {
    return null;
  }
  throw error;
};

export class ConversationLink {
  snapshot: HermesSnapshot | null = null;
  private held: HermesIncoming[] | null = null;
  private joinedId: string | null = null;
  private fingerprint = '';

  constructor(
    readonly socket: HermesWorkSocket,
    private readonly ref: HermesWorkRef,
    private readonly state: ConversationState,
    private position: EventPosition | null,
    private readonly isEngaged: () => boolean,
    private readonly onEffect: (effect: ConversationEffect) => void,
    private readonly reader: TranscriptReader,
  ) {
    socket.listen((incoming) => {
      this.receive(incoming);
    });
  }

  get reached(): EventPosition | null {
    return this.position;
  }

  get pace(): LinkPace {
    if (this.snapshot !== null) {
      return 'attached';
    }
    return this.joinedId !== null && this.state.isRunning ? 'following' : 'resting';
  }

  get mustAttach(): boolean {
    return this.isEngaged() && this.joinedId !== null && this.snapshot === null;
  }

  async open(): Promise<void> {
    await this.join(await locate(this.socket, this.ref));
    await this.refresh();
  }

  async check(): Promise<void> {
    const place = await locate(this.socket, this.ref);
    const isLost = this.joinedId !== null && place.liveId === null;
    const isNew = place.liveId !== null && place.liveId !== this.joinedId;
    const print = this.printOf(place);
    const hasMoved = print !== this.fingerprint;
    if (isLost || isNew) {
      await this.join(place);
    }
    this.state.describe(place.session);
    if (!isLost && !isNew) {
      await this.compare(place);
    }
    if (isLost || isNew || (this.joinedId === null && hasMoved)) {
      await this.refresh();
    }
    this.fingerprint = print;
    this.state.window.olderEnding =
      (await this.reader.missingEnding()) ?? this.state.window.olderEnding;
  }

  async refresh(): Promise<void> {
    const mark = this.state.mark();
    const { page, ending } = await this.reader.latest(this.socket);
    this.state.window.olderEnding = ending;
    this.state.accept(page, mark);
  }

  async rejoin(): Promise<void> {
    this.snapshot = null;
    await this.open();
  }

  async leave(): Promise<void> {
    const { snapshot } = this;
    this.snapshot = null;
    if (snapshot !== null) {
      await Promise.race([
        detachConversation(this.socket, this.ref, snapshot).catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, DETACH_TIMEOUT_MS).unref()),
      ]);
    }
    this.socket.close();
  }

  async pull(): Promise<void> {
    const { joinedId, position } = this;
    if (joinedId === null || position === null) {
      return;
    }
    const replay = await eventsSince(this.socket, this.ref, joinedId, position).catch(goneAsNull);
    if (replay === null || replay.snapshot_required) {
      this.onEffect('attach');
      return;
    }
    replay.events.forEach((event) => {
      this.onEffect(this.apply({ kind: 'event', event }));
    });
    this.state.requests.reask(replay.open_requests ?? []);
  }

  private async compare({ status }: HermesPlace): Promise<void> {
    const wasRunning = this.state.isRunning;
    if (this.snapshot === null && this.joinedId !== null) {
      this.state.observe(status);
    }
    await this.pull();
    if (status === 'idle' && this.state.isRunning) {
      this.onEffect('attach');
    }
    if (wasRunning && !this.state.isRunning) {
      this.onEffect('refresh');
    }
  }

  private async join(place: HermesPlace): Promise<void> {
    this.state.describe(place.session);
    this.fingerprint = this.printOf(place);
    if (place.liveId === null) {
      this.part();
      return;
    }
    if (!this.isEngaged()) {
      await this.follow(place.liveId, place.status);
      return;
    }
    await this.attach(place.liveId);
  }

  private part(): void {
    this.snapshot = null;
    this.joinedId = null;
    this.position = null;
    this.state.detach();
  }

  private async follow(liveId: string, status: string | null): Promise<void> {
    const found = await lookBack(this.socket, this.ref, liveId, this.position).catch(goneAsNull);
    if (found === null) {
      this.part();
      return;
    }
    const { replay, isContinued } = found;
    this.begin(liveId, replay.replay_epoch, isContinued);
    this.state.observe(status);
    replay.events.forEach((event) => this.apply({ kind: 'event', event }));
    this.state.requests.reask(replay.open_requests ?? []);
    this.snapshot = null;
    this.joinedId = liveId;
    this.position = { epoch: replay.replay_epoch, sequence: replay.latest_seq };
  }

  private begin(liveId: string, epoch: string, isContinued: boolean): void {
    const isOther = this.joinedId !== null && this.joinedId !== liveId;
    if (isOther || this.position?.epoch !== epoch) {
      this.state.forgetQueue();
    }
    if (!isContinued) {
      this.state.restart();
      this.position = null;
    }
  }

  private async attach(liveId: string): Promise<void> {
    this.held = [];
    const { snapshot, events, isContinued } = await attachQuietly(
      this.socket,
      this.ref,
      liveId,
      this.position,
    );
    this.begin(liveId, snapshot.replay_epoch, isContinued);
    events
      .filter(({ seq }) => (seq ?? 0) <= snapshot.last_sequence)
      .forEach((event) => this.apply({ kind: 'event', event }));
    this.snapshot = snapshot;
    this.joinedId = liveId;
    this.position = { epoch: snapshot.replay_epoch, sequence: snapshot.last_sequence };
    this.state.attach(snapshot);
    const held = this.held;
    this.held = null;
    held.forEach((incoming) => {
      this.receive(incoming);
    });
  }

  private receive(incoming: HermesIncoming): void {
    if (this.held !== null) {
      this.held.push(incoming);
      return;
    }
    if (this.snapshot !== null && this.isOurs(incoming)) {
      this.onEffect(this.apply(incoming));
    }
  }

  private apply(incoming: HermesIncoming): ConversationEffect {
    if (incoming.kind === 'ask') {
      return this.state.receive(incoming);
    }
    const { seq, replay_epoch: epoch } = incoming.event;
    if (seq === null || seq === undefined) {
      return this.state.receive(incoming);
    }
    if (this.position !== null && epoch && epoch !== this.position.epoch) {
      return 'attach';
    }
    if (this.position !== null && seq <= this.position.sequence) {
      return 'none';
    }
    this.position = { epoch: epoch ?? this.position?.epoch ?? '', sequence: seq };
    return this.state.receive(incoming);
  }

  private isOurs(incoming: HermesIncoming): boolean {
    const id =
      incoming.kind === 'event' ? incoming.event.session_id : incoming.ask.params?.session_id;
    return id === undefined || id === null || id === '' || id === this.snapshot?.session_id;
  }

  private printOf({ session }: HermesPlace): string {
    return JSON.stringify([session?.title, session?.last_active_at, session?.message_count]);
  }
}
