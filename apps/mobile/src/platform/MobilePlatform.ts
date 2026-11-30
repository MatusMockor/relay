export interface MobilePlatform {
  openExternal(url: string): void;
  onBackground(listener: () => void): () => void;
}
