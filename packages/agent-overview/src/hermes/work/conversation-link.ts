import type { HermesWorkRef } from '@relay/shared/domain';
import type { ConversationEffect, ConversationState } from './conversation-state';
import {
  attachQuietly,
  detachConversation,
  type EventPosition,
  eventsSince,
  type HermesPlace,
  locate,
} from './hermes-attachment';
import { readTranscript } from './hermes-transcript';
import type { HermesIncoming } from './hermes-work-frames';
import type { HermesSnapshot } from './hermes-work-schemas';
import type { HermesWorkSocket } from './hermes-work-socket';

const DETACH_TIMEOUT_MS = 1_500;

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
    private readonly onEffect: (effect: ConversationEffect) => void,
  ) {
    socket.listen((incoming) => {
      this.receive(incoming);
    });
  }

  get reached(): EventPosition | null {
    return this.position;
  }

  async open(): Promise<void> {
    await this.join(await locate(this.socket, this.ref));
    await this.refresh();
  }

  async check(): Promise<void> {
    const place = await locate(this.socket, this.ref);
    const isLost = this.snapshot !== null && place.liveId === null;
    const isNew = place.liveId !== null && place.liveId !== this.joinedId;
    const print = this.printOf(place);
    const hasMoved = print !== this.fingerprint;
    if (isLost || isNew) {
      await this.join(place);
    }
    this.state.describe(place.session);
    if (!isLost && !isNew) {
      await this.reconcile();
    }
    if (place.isIdle && this.state.isRunning) {
      this.onEffect('attach');
    }
    if (isLost || isNew || (this.snapshot === null && hasMoved)) {
      await this.refresh();
    }
    this.fingerprint = print;
  }

  async refresh(): Promise<void> {
    const mark = this.state.mark();
    this.state.accept(await readTranscript(this.socket, this.ref), mark);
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

  private async reconcile(): Promise<void> {
    const { snapshot, position } = this;
    if (snapshot === null || position === null) {
      return;
    }
    const replay = await eventsSince(this.socket, this.ref, snapshot.session_id, position);
    if (replay.snapshot_required) {
      this.onEffect('attach');
      return;
    }
    replay.events.forEach((event) => {
      this.onEffect(this.apply({ kind: 'event', event }));
    });
    this.state.requests.reask(replay.open_requests ?? []);
  }

  private async join(place: HermesPlace): Promise<void> {
    this.state.describe(place.session);
    this.fingerprint = this.printOf(place);
    if (place.liveId === null) {
      this.snapshot = null;
      this.joinedId = null;
      this.position = null;
      this.state.detach();
      return;
    }
    this.held = [];
    const { snapshot, events, isContinued } = await attachQuietly(
      this.socket,
      this.ref,
      place.liveId,
      this.position,
    );
    if (!isContinued) {
      this.state.turn.begin('');
      this.position = null;
    }
    events
      .filter(({ seq }) => (seq ?? 0) <= snapshot.last_sequence)
      .forEach((event) => this.apply({ kind: 'event', event }));
    this.snapshot = snapshot;
    this.joinedId = place.liveId;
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
