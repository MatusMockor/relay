import type { LaunchFailureReason, SourceContainer, SourceMessage } from '@relay/agent-launch';
import type { PickerState } from '../picker/picker-state';

export type DraftPhase =
  | { name: 'choosing' }
  | { name: 'launching' }
  | { name: 'started'; projectTitle: string; url: string; choiceSaved: boolean }
  | { name: 'failed'; reason: LaunchFailureReason; detail: string };

export interface LaunchDraft {
  id: string;
  container: SourceContainer;
  preferenceContainerId: string;
  messages: SourceMessage[];
  selectedMessages: SourceMessage[];
  expiresAt: number;
  remember: boolean;
  picker: PickerState | null;
  phase: DraftPhase;
}
