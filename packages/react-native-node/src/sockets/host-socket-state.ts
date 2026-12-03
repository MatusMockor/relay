import type { RawSocket } from './raw-socket';
import type { SocketTarget } from './socket-errors';
import { type ReplyProgress, type StartTlsCommand, StartTlsWatch } from './starttls-watch';

export class HostSocketState {
  bytesReceived = 0;
  handshaking = true;
  errored = false;
  private watch: StartTlsWatch | undefined;
  private upgradeHold = false;
  private flowPaused = false;
  private readPending = true;

  constructor(
    readonly target: SocketTarget,
    public raw: RawSocket,
    public secure: boolean,
  ) {}

  get fresh(): boolean {
    return this.bytesReceived === 0 && this.watch === undefined && !this.secure;
  }

  get awaitingUpgrade(): boolean {
    return this.watch?.state === 'complete';
  }

  get watchesStartTls(): boolean {
    return this.watch !== undefined;
  }

  replaceRaw(raw: RawSocket): void {
    this.raw = raw;
    this.secure = true;
    this.handshaking = true;
    this.readPending = true;
  }

  holdForUpgrade(command: StartTlsCommand): void {
    if (!this.readsHeld) {
      this.raw.holdReads();
    }
    this.watch = new StartTlsWatch(command);
    this.upgradeHold = true;
  }

  received(chunk: Uint8Array): ReplyProgress | undefined {
    this.bytesReceived += chunk.byteLength;
    this.handshaking = false;
    this.readPending = !this.readsHeld;
    if (this.watch === undefined) {
      return undefined;
    }
    const progress = this.watch.feed(chunk);
    if (progress === 'incomplete') {
      this.readNextUnlessPaused();
    }
    return progress;
  }

  startedTls(): void {
    this.watch = undefined;
    this.secure = true;
    this.handshaking = true;
    this.releaseUpgradeHold();
  }

  refusedUpgrade(): void {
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

  private releaseUpgradeHold(): void {
    this.upgradeHold = false;
    if (this.flowPaused) {
      return;
    }
    this.raw.releaseReads();
    this.readPending = true;
  }
}
