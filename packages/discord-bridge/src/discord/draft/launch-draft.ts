import type {
  LaunchFailureReason,
  LaunchRequest,
  SourceContainer,
  SourceMessage,
} from '@relay/agent-launch';
import type { LoadFailure } from '../picker/load-failure';
import type { PickerState } from '../picker/picker-state';
import type { FolderLoad, ProjectAdding } from '../projects/project-adding';

export interface AcceptedLaunch {
  request: LaunchRequest;
  projectTitle: string;
  modelLabel: string;
}

export interface EarlierThread {
  url: string;
  choiceSaved: boolean;
}

export type DraftPhase =
  | { name: 'choosing' }
  | { name: 'cancelled' }
  | { name: 'launching'; launch: AcceptedLaunch }
  | { name: 'started'; projectTitle: string; url: string; choiceSaved: boolean }
  | { name: 'failed'; launch: AcceptedLaunch; reason: LaunchFailureReason; detail: string };

export interface LaunchDraft {
  id: string;
  revision: number;
  attempt: number;
  container: SourceContainer;
  preferenceContainerId: string;
  messages: SourceMessage[];
  selectedMessages: SourceMessage[];
  expiresAt: number;
  remember: boolean;
  isUnsettled: boolean;
  earlier: EarlierThread | null;
  load: symbol | null;
  loadFailure: LoadFailure | null;
  picker: PickerState | null;
  adding: ProjectAdding | null;
  folderLoad: FolderLoad | null;
  signInAdvice: string;
  phase: DraftPhase;
}

export type DraftChange = (draft: LaunchDraft) => LaunchDraft;
