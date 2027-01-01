import type { PaperclipAgentConfig } from '@relay/shared/domain';
import type { AgentWorkSource } from '../../work/agent-work-source';
import { connectPaperclip, type PaperclipLinkLimits } from '../paperclip-connector';
import { PaperclipWorkHttp } from './paperclip-work-http';
import { PaperclipWorkSource } from './paperclip-work-source';
import { DEFAULT_WORK_PACE, type WorkPace } from './work-pace';

export interface PaperclipWorkInput {
  readonly config: PaperclipAgentConfig;
  readonly lifetime: AbortSignal;
  readonly sshFile?: string;
  readonly now?: () => Date;
  readonly pace?: WorkPace;
}

export type PaperclipWorkFactory = (input: PaperclipWorkInput) => AgentWorkSource<'paperclip'>;

const LIMITS: PaperclipLinkLimits = {
  timeoutMs: 60_000,
  maxBytes: 32 * 1024 * 1024,
  ssh: { commandMs: 210_000, reuseMs: 120_000 },
};

export const createPaperclipWork: PaperclipWorkFactory = ({
  config,
  lifetime,
  sshFile,
  pace = DEFAULT_WORK_PACE,
}) => {
  const link = connectPaperclip(config.connection, {
    limits: LIMITS,
    ...(sshFile === undefined ? {} : { sshFile }),
  });
  lifetime.addEventListener(
    'abort',
    () => {
      link.close();
    },
    { once: true },
  );
  return new PaperclipWorkSource(new PaperclipWorkHttp(link.transport, link.origin), pace);
};
