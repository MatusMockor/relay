import type { AgentWorkDecisionOf } from '../../work/agent-work-source';
import type { CommentSearch } from './owner-comment';
import type { PaperclipTask } from './paperclip-task';
import type { PaperclipWorkReads } from './paperclip-work-reads';
import type { PaperclipWorkWrites } from './paperclip-work-writes';

export interface DecisionContext {
  readonly input: AgentWorkDecisionOf<'paperclip'>;
  readonly reads: PaperclipWorkReads;
  readonly writes: PaperclipWorkWrites;
}

export interface DecisionHandler {
  readonly prefix: string;
  send(context: DecisionContext, task: PaperclipTask): Promise<void>;
  landed(context: DecisionContext, search: CommentSearch): Promise<boolean>;
}
