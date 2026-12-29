import type { AiModelOption, AiRunnerKind } from '@relay/shared/domain';

export interface CliModelSource {
  readonly runner: AiRunnerKind;
  list(executable: string): Promise<AiModelOption[]>;
}

export interface CliModelSourceOptions {
  readonly timeoutMs?: number;
}

export const DEFAULT_LIST_TIMEOUT_MS = 20_000;
