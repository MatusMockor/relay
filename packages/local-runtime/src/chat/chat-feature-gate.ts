import { ForbiddenError } from '@relay/engine';
import { type DeviceSettings, isChatEnabled } from '@relay/shared/domain';

export const CHAT_DISABLED_MESSAGE = 'Slack je v Relay skrytý alebo nebeží lokálny režim.';

export interface ChatFeatureSettings {
  get(): Promise<DeviceSettings>;
  onChange(listener: (settings: DeviceSettings) => void): () => void;
}

export class ChatFeatureGate {
  constructor(private readonly settings: Pick<ChatFeatureSettings, 'get'>) {}

  async isEnabled(): Promise<boolean> {
    return isChatEnabled(await this.settings.get());
  }

  async assertEnabled(): Promise<void> {
    if (await this.isEnabled()) {
      return;
    }
    throw new ForbiddenError(CHAT_DISABLED_MESSAGE);
  }
}
