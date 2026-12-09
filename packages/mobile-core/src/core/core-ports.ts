import { type Logger, ValidationError } from '@relay/engine';
import {
  EventHub,
  type JsonDocument,
  type LogRecord,
  type LogSink,
  type PowerEvents,
  type PowerListener,
  type SecretStore,
} from '@relay/local-runtime';
import type { QueueStall } from '@relay/store-sqlite/expo';
import { z } from 'zod';
import { safePost } from '../channel/safe-post';
import type { FromCore } from '../protocol/from-core';
import type { DocumentName } from '../protocol/platform-call';
import type { CorePowerEvent } from '../protocol/to-core';
import type { PlatformCalls } from './platform-calls';

const SecretValueSchema = z.string().nullable();
const ReplacedSchema = z.boolean();

const expectResult = <Value>(schema: z.ZodType<Value>, value: unknown, call: string): Value => {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new ValidationError(`Unexpected platform result for ${call}`);
  }
  return parsed.data;
};

export class RemoteSecretStore implements SecretStore {
  constructor(private readonly calls: PlatformCalls) {}

  async get(key: string): Promise<string | null> {
    const value = await this.calls.call({ type: 'secrets.get', key });
    return expectResult(SecretValueSchema, value, 'secrets.get');
  }

  async set(key: string, value: string): Promise<void> {
    await this.calls.call({ type: 'secrets.set', key, value });
  }

  async delete(key: string): Promise<void> {
    await this.calls.call({ type: 'secrets.delete', key });
  }

  async replace(key: string, expected: string, next: string): Promise<boolean> {
    const value = await this.calls.call({ type: 'secrets.replace', key, expected, next });
    return expectResult(ReplacedSchema, value, 'secrets.replace');
  }
}

export class RemoteJsonDocument<Value> implements JsonDocument<Value> {
  constructor(
    private readonly calls: PlatformCalls,
    private readonly name: DocumentName,
    private readonly schema: z.ZodType<Value>,
  ) {}

  async read(): Promise<Value | null> {
    const value = await this.calls.call({ type: 'document.read', name: this.name });
    const parsed = this.schema.safeParse(value);
    return parsed.success ? parsed.data : null;
  }

  async write(value: Value): Promise<void> {
    await this.calls.call({ type: 'document.write', name: this.name, value });
  }
}

export class RemotePowerEvents implements PowerEvents {
  private readonly suspend = new EventHub<null>();
  private readonly resume = new EventHub<null>();

  constructor(private latest?: CorePowerEvent) {}

  get suspended(): boolean {
    return this.latest === 'suspend';
  }

  onSuspend(listener: PowerListener): () => void {
    return this.suspend.subscribe(listener);
  }

  onResume(listener: PowerListener): () => void {
    return this.resume.subscribe(listener);
  }

  emit(event: CorePowerEvent): void {
    this.latest = event;
    const hub = event === 'suspend' ? this.suspend : this.resume;
    hub.publish(null);
  }
}

const describeErrors = (_key: string, value: unknown): unknown =>
  value instanceof Error ? { name: value.name, message: value.message } : value;

const formatRecord = (record: LogRecord): string => {
  if (Object.keys(record.context).length === 0) {
    return record.message;
  }
  try {
    return `${record.message} ${JSON.stringify(record.context, describeErrors)}`;
  } catch {
    return record.message;
  }
};

export class HostLogSink implements LogSink {
  constructor(private readonly post: (message: FromCore) => void) {}

  write(record: LogRecord): void {
    safePost(this.post, { type: 'log', level: record.level, line: formatRecord(record) });
  }
}

export const queueStallLogger =
  (logger: Logger) =>
  ({ heldMs, waiting, waiterKind, waiterStack }: QueueStall): void => {
    try {
      logger.warn('SQLite queue is stalled behind a unit of work', {
        heldMs,
        waiting,
        waiterKind,
        waiterStack,
      });
    } catch {
      return;
    }
  };
