import type { T3Session } from '../contract';

export type T3GrantedMode = T3Session['grantedMode'];
export type T3RuntimeMode = Exclude<T3GrantedMode, 'read-only'>;
export type T3InteractionMode = 'default' | 'plan';

export interface T3EnvironmentLink {
  environmentId: string;
  label: string;
  status: 'reachable' | 'unreachable' | 'expired';
  access: string;
  expiresAt: string | null;
  lastError: string | null;
}

export interface T3EnvironmentLinks {
  environmentId: string;
  links: T3EnvironmentLink[];
}

export interface T3ProjectQuery {
  environmentId?: string;
  cursor?: number;
  limit?: number;
}

export interface T3TrackedFolder {
  path: string;
  name: string;
}

export interface T3Project {
  id: string;
  title: string;
  workspaceRoot?: string | null;
  trackedFolders?: T3TrackedFolder[] | null;
  repositoryIdentity?: { canonicalKey: string } | null;
  updatedAt?: string | null;
  deletedAt?: string | null;
  archivedAt?: string | null;
}

export interface T3ProjectPage {
  projects: T3Project[];
  nextCursor: number | null;
}

export interface T3NewProject {
  environmentId?: string;
  workspaceRoot: string;
  title: string;
}

export interface T3CapabilitiesQuery {
  environmentId?: string;
  search?: string;
  refresh?: boolean;
}

export interface T3Model {
  id: string;
  label?: string;
  favorite?: boolean;
}

export interface T3Provider {
  providerInstanceId: string;
  driverKind: string;
  displayName: string | null;
  models: T3Model[];
  omittedModels?: number;
  runtimeModes?: T3GrantedMode[];
  canRunChildTask: boolean;
  constraints: string[];
}

export interface T3Capabilities {
  runtimeMode: T3GrantedMode;
  interactionMode: T3InteractionMode;
  providers: T3Provider[];
}
