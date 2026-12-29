import type { AiMailToolsEndpoint } from '@relay/engine';
import { CHAT_READ_TOOLS, type AgentToolName } from '../prompts/mail-tools';

const CHAT_TOOL_NAMES: ReadonlySet<AgentToolName> = new Set(CHAT_READ_TOOLS);

export function offersChatTools(endpoint: AiMailToolsEndpoint | null): boolean {
  return endpoint?.chatTools === true;
}

export function offeredTools(
  tools: readonly AgentToolName[],
  endpoint: AiMailToolsEndpoint | null,
): readonly AgentToolName[] {
  if (offersChatTools(endpoint)) {
    return tools;
  }
  return tools.filter((tool) => !CHAT_TOOL_NAMES.has(tool));
}
