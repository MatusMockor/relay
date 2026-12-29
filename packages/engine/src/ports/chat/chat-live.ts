import type { ChatLiveEvent } from '../../model/chat';

export interface ChatLiveListener {
  onEvent(event: ChatLiveEvent): void;
  onClosed(error: Error | null): void;
  onInterrupted?(error: Error): void;
  onRestored?(): void;
}

export interface ChatLiveSession {
  close(): Promise<void>;
}
