import { base64OfBytes } from './base64-chunk';
import { RELAY_WRITE_SEGMENT_BYTES, writeSegments } from './write-segments';
import { RELAY_WRITE_WINDOW_BYTES, WriteWindow } from './write-window';

export type WriteCallback = (error?: Error | null) => void;

export class ChannelWriter {
  private readonly window = new WriteWindow(RELAY_WRITE_WINDOW_BYTES);
  private parked: WriteCallback | undefined;

  constructor(private readonly post: (data: string, whole: boolean) => void) {}

  write(bytes: Uint8Array, callback: WriteCallback): void {
    const segments = writeSegments(bytes, RELAY_WRITE_SEGMENT_BYTES);
    this.postAll(segments, segments.length === 1, callback);
  }

  acknowledge(bytes: number): void {
    this.window.acknowledge(bytes);
  }

  fail(error: Error): void {
    this.window.fail(error);
    const parked = this.parked;
    this.parked = undefined;
    parked?.(this.window.failed ?? error);
  }

  private postAll(remaining: Uint8Array[], whole: boolean, callback: WriteCallback): void {
    for (let segment = remaining[0]; segment !== undefined; segment = remaining[0]) {
      const failure = this.window.failed;
      if (failure !== undefined) {
        callback(failure);
        return;
      }
      if (!this.window.reserve(segment.byteLength)) {
        this.park(remaining, whole, callback);
        return;
      }
      remaining.shift();
      this.post(base64OfBytes(segment), whole);
    }
    callback();
  }

  private park(remaining: Uint8Array[], whole: boolean, callback: WriteCallback): void {
    this.parked = callback;
    this.window.whenFree(remaining[0]?.byteLength ?? 0, () => {
      this.parked = undefined;
      this.postAll(remaining, whole, callback);
    });
  }
}
