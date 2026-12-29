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

export interface LaunchAgent {
  instanceId: string;
  model: string;
  label: string;
}

export interface AgentDirectory {
  machines(): Promise<LaunchMachine[]>;
  projects(environmentId: string): Promise<LaunchProject[]>;
  agents(environmentId: string): Promise<LaunchAgent[]>;
  allowedActions(environmentId: string): Promise<AgentAction[]>;
}
