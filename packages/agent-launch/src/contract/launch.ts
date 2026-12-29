import type { AgentAction } from './action';
import type { SourceContainer, SourceMessage } from './source';

export interface LaunchChoice {
  environmentId: string;
  projectId: string;
  instanceId: string;
  model: string;
  action: AgentAction;
}

export interface LaunchRequest {
  requestKey: string;
  container: SourceContainer;
  messages: SourceMessage[];
  choice: LaunchChoice;
  note: string | null;
}

export type LaunchFailureReason =
  | 'sign-in-required'
  | 'machine-offline'
  | 'machine-expired'
  | 'project-missing'
  | 'agent-unavailable'
  | 'access-denied'
  | 'uncertain'
  | 'unavailable';

export type LaunchOutcome =
  | { status: 'started'; environmentId: string; threadId: string; url: string }
  | { status: 'failed'; reason: LaunchFailureReason; detail: string };

export interface AgentLauncher {
  launch(request: LaunchRequest): Promise<LaunchOutcome>;
}
