import type { PaperclipAgentConfig } from '@relay/shared/domain';
import type { AgentWorkSource } from '../../work/agent-work-source';
import { unsupportedAgentWork } from '../../work/unsupported-agent-work';

export interface PaperclipWorkInput {
  readonly config: PaperclipAgentConfig;
  readonly lifetime: AbortSignal;
  readonly sshFile?: string;
  readonly now?: () => Date;
}

export type PaperclipWorkFactory = (input: PaperclipWorkInput) => AgentWorkSource<'paperclip'>;

export const createPaperclipWork: PaperclipWorkFactory = () => unsupportedAgentWork('paperclip');
