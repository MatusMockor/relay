import type { AiEvent, AiRunnerKind } from '@relay/shared/domain';

const RUNNER_NAMES: Readonly<Record<AiRunnerKind, string>> = {
  claude: 'Claude Code',
  codex: 'Codex',
};

export const unavailableModel = (runner: AiRunnerKind, model: string): AiEvent => ({
  type: 'failed',
  code: 'process_failed',
  message: `Model „${model}“ už ${RUNNER_NAMES[runner]} neponúka. Vyber iný model.`,
});
