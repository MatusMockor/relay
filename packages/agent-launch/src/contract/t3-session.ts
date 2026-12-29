export interface T3Session {
  accessToken: string;
  expiresAt: string;
  environmentId: string;
  resource: string;
  grantedMode: 'read-only' | 'approval-required' | 'auto-accept-edits' | 'auto' | 'full-access';
}

export interface T3SessionStore {
  load(): Promise<T3Session | null>;
  save(session: T3Session): Promise<void>;
  clear(): Promise<void>;
}
