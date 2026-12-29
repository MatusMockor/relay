import type { AgentAction } from './action';

export type MachineStatus = 'online' | 'offline' | 'expired';

export interface LaunchMachine {
  environmentId: string;
  label: string;
  status: MachineStatus;
  isLocal: boolean;
}

export interface LaunchFolder {
  path: string;
  name: string;
}

export interface LaunchProject {
  environmentId: string;
  projectId: string;
  title: string;
  repositoryKey: string | null;
  workspaceRoot: string | null;
  folders: LaunchFolder[];
  isScratch: boolean;
  updatedAt: string | null;
}

export interface ModelReference {
  instanceId: string;
  driverKind: string | null;
  model: string;
}

export interface LaunchAgent {
  instanceId: string;
  driverKind: string;
  provider: string;
  vendor: string | null;
  model: string;
  modelName: string;
  label: string;
}

export interface AgentDirectory {
  machines(): Promise<LaunchMachine[]>;
  projects(environmentId: string): Promise<LaunchProject[]>;
  agents(environmentId: string, wanted?: readonly ModelReference[]): Promise<LaunchAgent[]>;
  allowedActions(environmentId: string): Promise<AgentAction[]>;
}
