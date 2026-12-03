import type { Channel } from '../../src/channel/channel';
import { type ToCore, ToCoreSchema } from '../../src/protocol/to-core';

export interface ManualCoreOptions {
  readonly confirmShutdown?: boolean;
}

export class ManualCore {
  readonly received: ToCore[] = [];

  constructor(
    private readonly channel: Channel<unknown>,
    { confirmShutdown = true }: ManualCoreOptions = {},
  ) {
    channel.onMessage((raw) => {
      const parsed = ToCoreSchema.safeParse(raw);
      if (!parsed.success) {
        return;
      }
      this.received.push(parsed.data);
      if (confirmShutdown && parsed.data.type === 'shutdown') {
        channel.post({ type: 'closed' });
      }
    });
  }

  post(message: unknown): void {
    this.channel.post(message);
  }

  types(): string[] {
    return this.received.map((message) => message.type);
  }

  streamIds(): string[] {
    return this.received.flatMap((message) =>
      message.type === 'stream.start' ? [message.envelope.streamId] : [],
    );
  }
}
