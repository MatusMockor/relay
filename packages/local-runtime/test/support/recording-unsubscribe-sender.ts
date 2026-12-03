import type { UnsubscribeSender } from '@relay/engine';
import type { UnsubscribeUrl } from '@relay/shared/domain';

export class RecordingUnsubscribeSender implements UnsubscribeSender {
  readonly urls: UnsubscribeUrl[] = [];

  sendOneClick(url: UnsubscribeUrl): Promise<void> {
    this.urls.push(url);
    return Promise.resolve();
  }
}
