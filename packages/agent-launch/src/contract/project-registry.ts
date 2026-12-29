import type { LaunchProject } from './directory';

export type AddProjectFailureReason =
  | 'sign-in-required'
  | 'access-denied'
  | 'machine-offline'
  | 'machine-expired'
  | 'invalid-path'
  | 'folder-missing'
  | 'project-hidden'
  | 'refused'
  | 'uncertain'
  | 'unavailable';

export interface NewProject {
  environmentId: string;
  workspaceRoot: string;
}

export type AddProjectOutcome =
  | { status: 'added' | 'existing'; project: LaunchProject; projects: LaunchProject[] }
  | { status: 'failed'; reason: AddProjectFailureReason };

export interface ProjectRegistry {
  add(project: NewProject): Promise<AddProjectOutcome>;
}

export interface ProjectLists {
  refreshProjects(environmentId: string): Promise<LaunchProject[]>;
}

export interface ProjectAccess {
  canAddProjects(environmentId: string): Promise<boolean>;
}
