import type { LaunchChoice, LaunchOutcome } from './launch';
import type { SourceContainer } from './source';

export interface LaunchRecord {
  requestKey: string;
  container: SourceContainer;
  choice: LaunchChoice;
  outcome: LaunchOutcome;
  createdAt: string;
}

export interface LaunchRecordRepository {
  find(requestKey: string): Promise<LaunchRecord | null>;
  save(record: LaunchRecord): Promise<void>;
}
