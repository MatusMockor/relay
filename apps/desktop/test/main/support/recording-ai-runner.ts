import type { AiRequest, AiRunner } from '@relay/engine';
import type { AiEvent } from '@relay/shared/domain';

export class RecordingAiRunner implements AiRunner {
  readonly kind = 'claude' as const;
  readonly requests: AiRequest[] = [];

  detect() {
    return Promise.resolve({
      runner: this.kind,
      installed: true,
      authenticated: true,
      version: '1.0.0',
      location: 'local' as const,
      executablePath: null,
    });
  }

  async *run(request: AiRequest): AsyncGenerator<AiEvent> {
    this.requests.push(request);
    yield { type: 'started', runner: this.kind };
    yield await Promise.resolve({
      type: 'completed' as const,
      output: { kind: 'rewrite' as const, text: 'Hotovo' },
    });
  }
}
