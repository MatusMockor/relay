import type { Logger } from '@relay/engine';
import { isChatEnabled } from '@relay/shared/domain';
import type { ChatFeatureSettings } from './chat-feature-gate';

export interface SwitchableBackground {
  start(): Promise<void>;
  shutdown(): Promise<void>;
}

export interface ChatVoice {
  speak(): void;
  silence(): void;
}

export class FeatureAwareChatBackground {
  private unsubscribe: (() => void) | null = null;
  private transition: Promise<void> = Promise.resolve();
  private enabled: boolean | null = null;
  private running = false;
  private interrupted = false;

  constructor(
    private readonly settings: ChatFeatureSettings,
    private readonly background: SwitchableBackground,
    private readonly voice: ChatVoice,
    private readonly logger: Logger,
  ) {}

  async start(): Promise<void> {
    this.subscribe();
    await this.enqueue(async () => {
      const enabled = isChatEnabled(await this.settings.get());
      if (this.isOpen() && this.enabled === null) {
        this.follow(enabled);
      }
      await this.settle();
    });
  }

  async stop(): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.interrupted = true;
    await this.enqueue(() => this.settle());
  }

  private subscribe(): void {
    if (this.isOpen()) {
      return;
    }
    this.enabled = null;
    this.unsubscribe = this.settings.onChange((settings) => {
      this.follow(isChatEnabled(settings));
      void this.enqueue(() => this.settle());
    });
  }

  private follow(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.voice.speak();
      return;
    }
    this.interrupted = true;
    this.voice.silence();
  }

  private isOpen(): boolean {
    return this.unsubscribe !== null;
  }

  private isWanted(): boolean {
    return this.isOpen() && this.enabled === true;
  }

  private enqueue(step: () => Promise<void>): Promise<void> {
    const next = this.transition.then(step);
    this.transition = next.catch(() => undefined);
    return next;
  }

  private async settle(): Promise<void> {
    if (this.running && (this.interrupted || !this.isWanted())) {
      await this.switchTo(false);
    }
    if (this.running || !this.isWanted()) {
      return;
    }
    this.interrupted = false;
    await this.switchTo(true);
  }

  private async switchTo(running: boolean): Promise<void> {
    this.running = running;
    try {
      await (running ? this.background.start() : this.background.shutdown());
    } catch (error) {
      this.logger.error('Failed to switch chat background work', { running, error });
    }
  }
}
