import type { LaunchChoice, LaunchOutcome } from './launch';
import type { SourceContainer } from './source';

export interface LaunchRecord {
  requestKey: string;
  sourceFingerprint: string;
  container: SourceContainer;
  choice: LaunchChoice;
  remember: boolean;
  outcome: LaunchOutcome;
  isFollowUpPending: boolean;
  createdAt: string;
  signInKey?: string;
}

export interface LaunchRecordRepository {
  find(requestKey: string): Promise<LaunchRecord | null>;
  findBySource(sourceFingerprint: string): Promise<LaunchRecord[]>;
  save(record: LaunchRecord): Promise<void>;
}
