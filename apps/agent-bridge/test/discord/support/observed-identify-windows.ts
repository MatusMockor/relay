import type { IdentifyWindow, IdentifyWindowRepository } from '../../../src/discord';

export class ObservedIdentifyWindows implements IdentifyWindowRepository {
  attempts = 0;
  saved = 0;
  afterSave: Promise<unknown> = Promise.resolve();

  constructor(private readonly windows: IdentifyWindowRepository) {}

  find(applicationId: string): Promise<IdentifyWindow | null> {
    return this.windows.find(applicationId);
  }

  async save(applicationId: string, window: IdentifyWindow, signal: AbortSignal): Promise<void> {
    this.attempts += 1;
    await this.windows.save(applicationId, window, signal);
    this.saved += 1;
    await this.afterSave;
  }
}
