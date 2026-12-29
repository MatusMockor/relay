import type { T3Session, T3SessionStore } from '@relay/agent-launch';
import { parseJsonOrNull, type SecretStore } from '@relay/local-runtime';
import { IsoDateTimeSchema, LauncherServerUrlSchema } from '@relay/shared/domain';
import { z } from 'zod';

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

export class T3ConnectionStore {
  constructor(private readonly secrets: SecretStore) {}

  async load(): Promise<T3Connection | null> {
    const raw = await this.secrets.get(CONNECTION_KEY);
    if (raw === null) {
      return null;
    }
    const parsed = T3ConnectionSchema.safeParse(parseJsonOrNull(raw));
    return parsed.success ? parsed.data : null;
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

  private write(connection: { mcpUrl: string; session: T3Session | null }): Promise<void> {
    return this.secrets.set(CONNECTION_KEY, JSON.stringify(T3ConnectionSchema.parse(connection)));
  }
}
