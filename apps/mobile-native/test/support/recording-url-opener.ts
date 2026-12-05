import type { UrlOpener } from '@relay/local-runtime';

export class RecordingUrlOpener implements UrlOpener {
  readonly opened: string[] = [];

  open(url: string): Promise<void> {
    this.opened.push(url);
    return Promise.resolve();
  }
}
