import { z } from 'zod';

export const T3CredentialsSchema = z.object({
  mcpUrl: z.string(),
  accessToken: z.string().min(1),
  expiresAt: z.iso.datetime({ offset: true }),
});
export type T3Credentials = z.infer<typeof T3CredentialsSchema>;

export interface T3CredentialStore {
  get(): Promise<T3Credentials | null>;
  set(credentials: T3Credentials): Promise<void>;
  delete(): Promise<void>;
}
