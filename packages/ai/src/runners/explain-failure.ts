import type { AiModelAvailability } from '@relay/engine';
import type { AiRunnerKind } from '@relay/shared/domain';
import type { CliFailure } from './cli-dialect';

const RUNNER_NAMES: Readonly<Record<AiRunnerKind, string>> = {
  claude: 'Claude Code',
  codex: 'Codex',
};

export interface FailedRun {
  readonly runner: AiRunnerKind;
  readonly model: string | null;
  readonly availability: AiModelAvailability | null;
}

export async function explainFailure(failure: CliFailure, run: FailedRun): Promise<CliFailure> {
  if (failure.code !== 'process_failed' || run.model === null || run.availability === null) {
    return failure;
  }
  if (!(await run.availability.isUnlisted(run.runner, run.model))) {
    return failure;
  }
  return {
    code: failure.code,
    message: `Model „${run.model}“ sa nepodarilo spustiť, ${RUNNER_NAMES[run.runner]} ho už neponúka. Vyber iný model.`,
  };
}
