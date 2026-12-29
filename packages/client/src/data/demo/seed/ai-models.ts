import type { AiEffort, AiModelOption, AiRunnerModels } from '@relay/shared';

const CLAUDE_EFFORTS: AiEffort[] = ['low', 'medium', 'high', 'xhigh', 'max'];
const CODEX_EFFORTS: AiEffort[] = ['low', 'medium', 'high', 'xhigh'];

const claude = (
  id: string,
  label: string,
  resolvedId: string,
  isDefault = false,
): AiModelOption => ({
  id,
  label,
  resolvedId,
  efforts: CLAUDE_EFFORTS,
  defaultEffort: null,
  isDefault,
});

const codex = (id: string, label: string, isDefault = false): AiModelOption => ({
  id,
  label,
  resolvedId: null,
  efforts: CODEX_EFFORTS,
  defaultEffort: 'medium',
  isDefault,
});

export const demoAiModels = (refreshedAt: string): AiRunnerModels[] => [
  {
    runner: 'claude',
    refreshedAt,
    models: [
      claude('opus', 'Opus 5.5', 'claude-opus-5-5', true),
      claude('sonnet', 'Sonnet 5.5', 'claude-sonnet-5-5'),
      claude('haiku', 'Haiku 5.5', 'claude-haiku-5-5'),
    ],
  },
  {
    runner: 'codex',
    refreshedAt,
    models: [
      codex('gpt-6.1-sol', 'GPT-6.1 Sol', true),
      codex('gpt-6-astra', 'GPT-6 Astra'),
      codex('gpt-6-luna', 'GPT-6 Luna'),
    ],
  },
];
