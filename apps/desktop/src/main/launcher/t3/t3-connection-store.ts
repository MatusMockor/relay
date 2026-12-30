import type { T3Session, T3SessionStore } from '@relay/agent-launch';
import { parseJsonOrNull, type SecretStore } from '@relay/local-runtime';
import { IsoDateTimeSchema, LauncherServerUrlSchema } from '@relay/shared/domain';
import { z } from 'zod';
import { type SlotWrite, type ValueSlot, writeWhile } from '../../secure/write-while';

const CONNECTION_KEY = 't3-connection';

const T3SessionSchema = z.object({
  accessToken: z.string().min(1),
  expiresAt: IsoDateTimeSchema,
  environmentId: z.string().min(1),
  resource: z.string().min(1),
  grantedMode: z.enum([
    'read-only',
    'approval-required',
    'auto-accept-edits',
    'auto',
    'full-access',
  ]),
});

const T3ConnectionSchema = z.object({
  mcpUrl: LauncherServerUrlSchema,
  session: T3SessionSchema.nullable().catch(null),
});
export type T3Connection = z.infer<typeof T3ConnectionSchema>;

const parseConnection = (raw: string | null): T3Connection | null => {
  if (raw === null) {
    return null;
  }
  const parsed = T3ConnectionSchema.safeParse(parseJsonOrNull(raw));
  return parsed.success ? parsed.data : null;
};

const serializeConnection = (connection: T3Connection): string =>
  JSON.stringify(T3ConnectionSchema.parse(connection));

export class T3ConnectionStore {
  private readonly slot: ValueSlot<string>;
  private changes: Promise<unknown> = Promise.resolve();

  constructor(secrets: SecretStore) {
    this.slot = {
      get: () => secrets.get(CONNECTION_KEY),
      set: (raw) => secrets.set(CONNECTION_KEY, raw),
      delete: () => secrets.delete(CONNECTION_KEY),
    };
  }

  async load(): Promise<T3Connection | null> {
    await this.changes;
    return this.read();
  }

  replaceWhile(signal: AbortSignal, connection: T3Connection): Promise<SlotWrite<T3Connection>> {
    return this.exclusive(async () => {
      const write = await writeWhile(signal, this.slot, serializeConnection(connection));
      return write.kept ? { kept: true, previous: parseConnection(write.previous) } : write;
    });
  }

  forget(): Promise<T3Connection | null> {
    return this.exclusive(async () => {
      const connection = await this.read();
      if (connection !== null) {
        await this.slot.set(serializeConnection({ ...connection, session: null }));
      }
      return connection;
    });
  }

  sessionsOf(mcpUrl: string): T3SessionStore {
    return {
      load: async () => {
        const connection = await this.load();
        return connection?.mcpUrl === mcpUrl ? connection.session : null;
      },
      save: (session) => this.write({ mcpUrl, session }),
      clear: () => this.write({ mcpUrl, session: null }),
    };
  }

  private async read(): Promise<T3Connection | null> {
    return parseConnection(await this.slot.get());
  }

  private write(connection: { mcpUrl: string; session: T3Session | null }): Promise<void> {
    return this.exclusive(() => this.slot.set(serializeConnection(connection)));
  }

  private exclusive<Result>(work: () => Promise<Result>): Promise<Result> {
    const next = this.changes.then(work);
    this.changes = next.catch(() => undefined);
    return next;
  }
}
