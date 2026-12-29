import type { IdentifyWindow, IdentifyWindowRepository } from '../../../src/discord';

export class MemoryIdentifyWindowRepository implements IdentifyWindowRepository {
  readonly windows = new Map<string, IdentifyWindow>();

  find(applicationId: string): Promise<IdentifyWindow | null> {
    return Promise.resolve(this.windows.get(applicationId) ?? null);
  }

  save(applicationId: string, window: IdentifyWindow): Promise<void> {
    this.windows.set(applicationId, window);
    return Promise.resolve();
  }
}
