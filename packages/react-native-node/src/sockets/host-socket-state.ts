import { base64ByteLength, base64OfBytes, decodedChunk } from './base64-chunk';
import type { RawSocket } from './raw-socket';
import type { SocketTarget } from './socket-errors';
import { type StartTlsCommand, StartTlsWatch } from './starttls-watch';

export type WriteAcknowledgement = (raw: RawSocket, error?: Error) => void;

interface QueuedWrite {
  readonly data: string;
  readonly acknowledge: WriteAcknowledgement;
}

export interface ReceivedChunk {
  readonly forward: string;
  readonly invalid: boolean;
}

const MAX_QUEUED_BYTES = 262_144;
const PRE_TLS_BYTES: ReceivedChunk = { forward: '', invalid: true };

export class HostSocketState {
  bytesReceived = 0;
  handshaking = true;
  errored = false;
  private watch: StartTlsWatch | undefined;
  private upgradeHold = false;
  private flowPaused = false;
  private readPending = true;
  private queuedWrites: QueuedWrite[] | undefined;
  private queuedBytes = 0;
  private unacknowledgedWrites = 0;

  constructor(
    readonly target: SocketTarget,
    public raw: RawSocket,
    public secure: boolean,
    readonly peerName?: string,
  ) {}

  get fresh(): boolean {
    return this.bytesReceived === 0 && this.watch === undefined && !this.secure;
  }

  get awaitingUpgrade(): boolean {
    return this.watch?.state === 'accepted';
  }

  get watchesStartTls(): boolean {
    return this.watch !== undefined;
  }

  get writesPending(): boolean {
    return this.unacknowledgedWrites > 0;
  }

  replaceRaw(raw: RawSocket): void {
    this.raw = raw;
    this.readPending = true;
    this.unacknowledgedWrites = 0;
    this.beginTls();
  }

  beginTls(): void {
    this.watch = undefined;
    this.secure = true;
    this.handshaking = true;
    this.queuedWrites = [];
  }

  send(data: string, acknowledge: WriteAcknowledgement): boolean {
    if (this.queuedWrites === undefined) {
      this.writeNow({ data, acknowledge });
      return true;
    }
    this.queuedBytes += base64ByteLength(data);
    this.queuedWrites.push({ data, acknowledge });
    return this.queuedBytes <= MAX_QUEUED_BYTES;
  }

  flushWritesAfterVerifiedHandshake(): void {
    this.handshaking = false;
    const queued = this.queuedWrites ?? [];
    this.queuedWrites = undefined;
    this.queuedBytes = 0;
    queued.forEach((write) => {
      this.writeNow(write);
    });
  }

  private writeNow({ data, acknowledge }: QueuedWrite): void {
    const raw = this.raw;
    this.unacknowledgedWrites += 1;
    raw.write(data, (error) => {
      if (raw === this.raw) {
        this.unacknowledgedWrites -= 1;
      }
      acknowledge(raw, error);
    });
  }

  holdForUpgrade(command: StartTlsCommand): void {
    if (!this.readsHeld) {
      this.raw.holdReads();
    }
    this.watch = new StartTlsWatch(command);
    this.upgradeHold = true;
  }

  received(chunk: string): ReceivedChunk {
    if (this.awaitingVerifiedHandshake) {
      return PRE_TLS_BYTES;
    }
    this.bytesReceived += base64ByteLength(chunk);
    this.handshaking = false;
    this.readPending = !this.readsHeld;
    if (this.watch === undefined) {
      return { forward: chunk, invalid: false };
    }
    return this.watched(this.watch, chunk);
  }

  private watched(watch: StartTlsWatch, chunk: string): ReceivedChunk {
    const bytes = decodedChunk(chunk);
    if (bytes === undefined) {
      return PRE_TLS_BYTES;
    }
    const { progress, replyBytes } = watch.feed(bytes);
    if (progress === 'incomplete') {
      this.readNextUnlessPaused();
    }
    if (progress === 'refused') {
      this.refusedUpgrade();
    }
    if (progress === 'invalid') {
      return PRE_TLS_BYTES;
    }
    if (replyBytes === bytes.byteLength) {
      return { forward: chunk, invalid: false };
    }
    return { forward: base64OfBytes(bytes.subarray(0, replyBytes)), invalid: false };
  }

  private refusedUpgrade(): void {
    this.watch = undefined;
    this.releaseUpgradeHold();
  }

  pauseFlow(): void {
    if (!this.readsHeld) {
      this.raw.holdReads();
    }
    this.flowPaused = true;
  }

  resumeFlow(): void {
    if (!this.flowPaused) {
      return;
    }
    this.flowPaused = false;
    if (this.upgradeHold) {
      this.readNextUnlessPaused();
      return;
    }
    this.raw.releaseReads();
    this.readPending = true;
  }

  private get awaitingVerifiedHandshake(): boolean {
    return this.queuedWrites !== undefined;
  }

  private get readsHeld(): boolean {
    return this.upgradeHold || this.flowPaused;
  }

  private readNextUnlessPaused(): void {
    if (this.flowPaused || this.readPending || this.watch?.state !== 'incomplete') {
      return;
    }
    this.raw.readNext();
    this.readPending = true;
  }

  releaseUpgradeHold(): void {
    this.upgradeHold = false;
    if (this.flowPaused) {
      return;
    }
    this.raw.releaseReads();
    this.readPending = true;
  }
}
