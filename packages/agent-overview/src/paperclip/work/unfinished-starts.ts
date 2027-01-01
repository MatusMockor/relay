import { createHash } from 'node:crypto';
import type { AgentWorkStartOf } from '../../work/agent-work-source';
import { AgentWorkError } from '../../work/agent-work-error';
import type { PaperclipWorkReads } from './paperclip-work-reads';
import type { PaperclipStoredIssue } from './paperclip-work-schemas';

type StartedWork = AgentWorkStartOf<'paperclip'>['work'];

export const WAITING_STATUS = 'backlog';

const keyOf = ({ companyId, agentId, text }: StartedWork): string =>
  createHash('sha256')
    .update(JSON.stringify([companyId, agentId, text]))
    .digest('hex');

export class UnfinishedStarts {
  private readonly issueIds = new Map<string, string>();

  keep(work: StartedWork, issueId: string): void {
    this.issueIds.set(keyOf(work), issueId);
  }

  forget(work: StartedWork): void {
    this.issueIds.delete(keyOf(work));
  }

  async find(work: StartedWork, reads: PaperclipWorkReads): Promise<PaperclipStoredIssue | null> {
    const issueId = this.issueIds.get(keyOf(work));
    if (issueId === undefined) {
      return null;
    }
    const issue = await reads.issue(issueId).catch((error: unknown) => {
      if (error instanceof AgentWorkError && error.reason === 'notFound') {
        return null;
      }
      throw error;
    });
    return issue?.status === WAITING_STATUS ? issue : null;
  }
}
