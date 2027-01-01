import type { SourceKind } from '../contract';
import { buildMessagePrompt } from './message-prompt';
import { buildOwnPrompt } from './own-prompt';
import type { LaunchPromptInput } from './prompt-input';

type PromptBuilder = (input: LaunchPromptInput) => string;

const BUILDERS: Readonly<Record<SourceKind, PromptBuilder>> = {
  discord: buildMessagePrompt,
  slack: buildMessagePrompt,
  mail: buildMessagePrompt,
  own: buildOwnPrompt,
};

export const buildLaunchPrompt: PromptBuilder = (input) =>
  BUILDERS[input.request.container.kind](input);
