import type { AgentAction } from './action';
import type { SourceContainer, SourceMessage } from './source';

export interface LaunchChoice {
  environmentId: string;
  projectId: string;
  folderPath: string | null;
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
  remember?: boolean;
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
  | 'folder-missing'
  | 'folder-required'
  | 'agent-unavailable'
  | 'access-denied'
  | 'uncertain'
  | 'unavailable';

export interface LaunchFollowUp {
  requestKey: string;
  launchedAt: string;
  choice: LaunchChoice;
  remember: boolean;
}

export interface StartedLaunch {
  status: 'started';
  environmentId: string;
  threadId: string;
  url: string;
  isEarlier?: boolean;
  followUps?: LaunchFollowUp[];
}

export type LaunchRepeatRisk = 'none' | 'new-sign-in' | 'linked-machine';

export interface FailedLaunch {
  status: 'failed';
  reason: LaunchFailureReason;
  detail: string;
  mayHaveStarted?: boolean;
  repeatRisk?: LaunchRepeatRisk;
}

export type LaunchOutcome = StartedLaunch | FailedLaunch;

export interface EarlierLaunches {
  started: StartedLaunch | null;
  unsettled: FailedLaunch | null;
}

export type LaunchContinuation = LaunchSource &
  Pick<LaunchRequest, 'messages' | 'note'> & { acceptedRisk: LaunchRepeatRisk };

export interface AgentLauncher {
  launch(request: LaunchRequest): Promise<LaunchOutcome>;
}

export interface LaunchContinuer {
  continueLaunch(launch: LaunchContinuation): Promise<LaunchOutcome>;
}

export interface LaunchReconciler {
  reconcile(source: LaunchSource): Promise<EarlierLaunches>;
  complete(requestKey: string): Promise<void>;
}
