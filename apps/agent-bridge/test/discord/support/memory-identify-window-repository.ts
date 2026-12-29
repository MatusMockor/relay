import type { IdentifyWindow, IdentifyWindowRepository } from '../../../src/discord';

export class MemoryIdentifyWindowRepository implements IdentifyWindowRepository {
  readonly windows = new Map<string, IdentifyWindow>();
  refusal: Error | null = null;
  saveGate: Promise<unknown> = Promise.resolve();

  find(applicationId: string): Promise<IdentifyWindow | null> {
    if (this.refusal !== null) {
      return Promise.reject(this.refusal);
    }
    return Promise.resolve(this.windows.get(applicationId) ?? null);
  }

  async save(applicationId: string, window: IdentifyWindow, signal: AbortSignal): Promise<void> {
    await this.saveGate;
    signal.throwIfAborted();
    if (this.refusal !== null) {
      return Promise.reject(this.refusal);
    }
    this.windows.set(applicationId, window);
  }
}
