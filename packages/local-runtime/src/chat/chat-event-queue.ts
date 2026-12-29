import type { ChatContentEvent } from '@relay/engine';

export type ChatEventWork = (event: ChatContentEvent) => Promise<void>;

export class ChatEventQueue {
  private tail: Promise<void> = Promise.resolve();
  private stopped = false;

  constructor(
    private readonly work: ChatEventWork,
    private readonly onFailure: (event: ChatContentEvent, error: unknown) => void,
  ) {}

  push(event: ChatContentEvent): void {
    this.tail = this.tail.then(() => this.process(event));
  }

  async stop(): Promise<void> {
    this.stopped = true;
    await this.tail;
  }

  private async process(event: ChatContentEvent): Promise<void> {
    if (this.stopped) {
      return;
    }
    try {
      await this.work(event);
    } catch (error) {
      this.onFailure(event, error);
    }
  }
}
