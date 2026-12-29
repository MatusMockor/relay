import { Writable } from 'node:stream';

export class MemoryOutput extends Writable {
  private content = '';

  get text(): string {
    return this.content;
  }

  override _write(chunk: Buffer, _encoding: BufferEncoding, callback: () => void): void {
    this.content += chunk.toString('utf8');
    callback();
  }
}
