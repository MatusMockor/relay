import type { AiModelAvailability } from '@relay/engine';
import type { AiRunnerKind } from '@relay/shared/domain';
import type { CliFailure } from './cli-dialect';
import { shortenMessage } from './shorten-message';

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
  const explanation = `Model „${run.model}“ nie je v zozname ${RUNNER_NAMES[run.runner]} a nepodarilo sa ho spustiť.`;
  return { code: failure.code, message: shortenMessage(`${explanation} ${failure.message}`) };
}
