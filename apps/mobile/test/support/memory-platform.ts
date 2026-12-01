import type { MobilePlatform } from '../../src/platform/MobilePlatform';

export class MemoryPlatform implements MobilePlatform {
  readonly opened: string[] = [];
  private readonly listeners = new Set<() => void>();

  openExternal(url: string): void {
    this.opened.push(url);
  }

  onBackground(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  goToBackground(): void {
    [...this.listeners].forEach((listener) => {
      listener();
    });
  }
}
