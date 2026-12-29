import { z } from 'zod';

export const HermesCredentialsSchema = z.object({
  baseUrl: z.string(),
  provider: z.string(),
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
});
export type HermesCredentials = z.infer<typeof HermesCredentialsSchema>;

export interface HermesCredentialStore {
  get(): Promise<HermesCredentials | null>;
  set(credentials: HermesCredentials): Promise<void>;
  replace(expected: HermesCredentials, next: HermesCredentials): Promise<boolean>;
  delete(): Promise<void>;
}
