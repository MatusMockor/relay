import type { Logger } from '@relay/engine';
import { isChatEnabled } from '@relay/shared/domain';
import type { ChatFeatureSettings } from './chat-feature-gate';

export interface SwitchableBackground {
  start(): Promise<void>;
  shutdown(): Promise<void>;
}

export class FeatureAwareChatBackground {
  private unsubscribe: (() => void) | null = null;
  private transition: Promise<void> = Promise.resolve();
  private enabled = false;

  constructor(
    private readonly settings: ChatFeatureSettings,
    private readonly background: SwitchableBackground,
    private readonly logger: Logger,
  ) {}

  async start(): Promise<void> {
    this.unsubscribe ??= this.settings.onChange((settings) => {
      void this.apply(isChatEnabled(settings));
    });
    await this.apply(isChatEnabled(await this.settings.get()));
  }

  async stop(): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = null;
    await this.apply(false);
  }

  private apply(enabled: boolean): Promise<void> {
    this.transition = this.transition.then(() => this.switchTo(enabled));
    return this.transition;
  }

  private async switchTo(enabled: boolean): Promise<void> {
    if (enabled === this.enabled) {
      return;
    }
    this.enabled = enabled;
    try {
      await (enabled ? this.background.start() : this.background.shutdown());
    } catch (error) {
      this.logger.error('Failed to switch chat background work', { enabled, error });
    }
  }
}
