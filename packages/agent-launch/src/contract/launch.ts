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
  repeat?: boolean;
}

export interface LaunchSource {
  container: SourceContainer;
  messages: readonly Pick<SourceMessage, 'id'>[];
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
  | {
      status: 'started';
      environmentId: string;
      threadId: string;
      url: string;
      isEarlier?: boolean;
    }
  | { status: 'failed'; reason: LaunchFailureReason; detail: string };

export interface AgentLauncher {
  launch(request: LaunchRequest): Promise<LaunchOutcome>;
}

export interface LaunchReconciler {
  reconcile(source: LaunchSource): Promise<LaunchOutcome | null>;
}
