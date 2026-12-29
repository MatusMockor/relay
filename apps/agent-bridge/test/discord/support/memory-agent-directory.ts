import type {
  AgentAction,
  AgentDirectory,
  LaunchAgent,
  LaunchMachine,
  LaunchProject,
} from '@relay/agent-launch';

export const LOCAL = 'env-local';
export const LAPTOP = 'env-laptop';

export const project = (
  environmentId: string,
  projectId: string,
  overrides: Partial<LaunchProject> = {},
): LaunchProject => ({
  environmentId,
  projectId,
  title: `Projekt ${projectId}`,
  repositoryKey: null,
  updatedAt: null,
  ...overrides,
});

export class MemoryAgentDirectory implements AgentDirectory {
  machineList: LaunchMachine[] = [
    { environmentId: LOCAL, label: 'Linux', status: 'online', isLocal: true },
    { environmentId: LAPTOP, label: 'Mac', status: 'offline', isLocal: false },
  ];
  projectLists = new Map<string, LaunchProject[]>([
    [
      LOCAL,
      [
        project(LOCAL, 'alpha', { repositoryKey: 'repo/alpha', updatedAt: '2026-12-01T00:00:00Z' }),
        project(LOCAL, 'beta', { repositoryKey: 'repo/beta', updatedAt: '2026-12-20T00:00:00Z' }),
      ],
    ],
    [
      LAPTOP,
      [
        project(LAPTOP, 'mac-gamma', { repositoryKey: 'repo/gamma' }),
        project(LAPTOP, 'mac-alpha', { repositoryKey: 'repo/alpha' }),
      ],
    ],
  ]);
  agentList: LaunchAgent[] = [
    { instanceId: 'claude', model: 'opus', label: 'Claude Opus' },
    { instanceId: 'codex', model: 'gpt', label: 'Codex GPT' },
  ];
  actionList: AgentAction[] = ['fix', 'check', 'propose'];
  gate: Promise<unknown> = Promise.resolve();
  failure: Error | null = null;
  listFailure: Error | null = null;

  machines(): Promise<LaunchMachine[]> {
    return this.answer(this.machineList);
  }

  projects(environmentId: string): Promise<LaunchProject[]> {
    if (this.listFailure !== null) {
      return Promise.reject(this.listFailure);
    }
    return this.answer(this.projectLists.get(environmentId) ?? []);
  }

  agents(): Promise<LaunchAgent[]> {
    return this.answer(this.agentList);
  }

  allowedActions(): Promise<AgentAction[]> {
    return this.answer(this.actionList);
  }

  private async answer<Result>(result: Result): Promise<Result> {
    await this.gate;
    return this.failure === null ? structuredClone(result) : Promise.reject(this.failure);
  }
}
