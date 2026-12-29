import type { T3InteractionMode, T3RuntimeMode } from './t3-directory';
import type { T3Attachment } from './t3-upload';

export type T3WorkspaceStrategy =
  | { type: 'root'; branch?: string }
  | {
      type: 'worktree';
      baseRef?: string;
      branch?: string;
      startFromOrigin?: boolean;
      repositories?: { path: string }[];
    };

export interface T3ModelSelection {
  instanceId: string;
  model: string;
}

export interface T3LaunchInput {
  environmentId?: string;
  projectId: string;
  title: string;
  message: string;
  modelSelection: T3ModelSelection;
  runtimeMode: T3RuntimeMode;
  interactionMode: T3InteractionMode;
  workspaceStrategy: T3WorkspaceStrategy;
  clientRequestId: string;
  attachments?: T3Attachment[];
}

export type T3RunStatus =
  | 'preparing'
  | 'queued'
  | 'starting'
  | 'running'
  | 'waiting'
  | 'completed'
  | 'interrupted'
  | 'failed'
  | 'cancelled'
  | 'rolled_back';

export type T3ThreadStatus = 'idle' | T3RunStatus;

export interface T3LaunchResult {
  threadId: string;
  projectId: string;
  link?: string;
  runId: string | null;
  status: T3RunStatus | null;
}

export interface T3ThreadLookup {
  environmentId?: string;
  projectId?: string;
  clientRequestId: string;
  archived?: boolean;
}

export interface T3Thread {
  threadId: string;
  projectId: string;
  title: string;
  link?: string;
  status: T3ThreadStatus;
}
