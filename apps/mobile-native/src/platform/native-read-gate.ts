import type { TcpNativeReadControl } from './tcp-native-read-control';

export class NativeReadGate {
  private nativePaused = false;
  private readOutstanding = true;
  private flowWanted = true;

  constructor(
    private readonly native: TcpNativeReadControl,
    private readonly id: number,
  ) {}

  hold(): void {
    this.flowWanted = false;
    if (this.nativePaused) {
      return;
    }
    this.native.pause(this.id);
    this.nativePaused = true;
  }

  readNext(): void {
    if (this.readOutstanding) {
      return;
    }
    this.native.resume(this.id);
    this.native.pause(this.id);
    this.nativePaused = true;
    this.readOutstanding = true;
  }

  release(): void {
    this.flowWanted = true;
    this.resumeWhenDrained();
  }

  get drained(): boolean {
    return this.nativePaused && !this.readOutstanding;
  }

  readCompleted(nextReadQueued: unknown): void {
    this.readOutstanding =
      typeof nextReadQueued === 'boolean' ? nextReadQueued : !this.nativePaused;
    if (this.flowWanted) {
      this.resumeWhenDrained();
    }
  }

  private resumeWhenDrained(): void {
    if (!this.drained) {
      return;
    }
    this.native.resume(this.id);
    this.nativePaused = false;
    this.readOutstanding = true;
  }
}
