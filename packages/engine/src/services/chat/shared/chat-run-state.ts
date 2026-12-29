import { ProviderError } from '../../../errors';
import { CHAT_STOPPED_MESSAGE } from './chat-failures';

type ChatRunMode = 'running' | 'paused' | 'silent';

export type ChatRunMark = number;

export class ChatRunState {
  private mode: ChatRunMode = 'running';
  private generation: ChatRunMark = 0;

  speak(): void {
    this.mode = 'running';
  }

  resume(): void {
    if (this.mode === 'silent') {
      return;
    }
    this.mode = 'running';
  }

  pause(): void {
    this.leave(this.mode === 'silent' ? 'silent' : 'paused');
  }

  silence(): void {
    this.leave('silent');
  }

  mark(): ChatRunMark {
    return this.generation;
  }

  isCurrent(mark: ChatRunMark): boolean {
    return this.mode === 'running' && mark === this.generation;
  }

  assertAudible(): void {
    if (this.mode !== 'silent') {
      return;
    }
    throw new ProviderError(CHAT_STOPPED_MESSAGE);
  }

  private leave(mode: ChatRunMode): void {
    this.mode = mode;
    this.generation += 1;
  }
}
