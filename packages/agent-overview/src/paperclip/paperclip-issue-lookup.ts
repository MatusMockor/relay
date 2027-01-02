import { AgentSourceError } from '../core/agent-source-error';
import type { PaperclipClient } from './paperclip-client';
import type { PaperclipIssue } from './paperclip-schemas';

const OPEN_PAGE = 1_000;
const MAX_OPEN_PAGES = 5;
const CLOSED_PAGE = 50;
const MAX_CLOSED_PAGES = 5;

export interface ClosedIssues {
  readonly issues: readonly PaperclipIssue[];
  readonly coverage: 'full' | 'partial' | 'failed';
}

export const readOpenIssues = async (
  client: PaperclipClient,
  companyId: string,
  wanted: readonly string[],
): Promise<PaperclipIssue[]> => {
  const found = new Map<string, PaperclipIssue>();
  for (let page = 0; page < MAX_OPEN_PAGES; page += 1) {
    const issues = await client.openIssues(companyId, OPEN_PAGE, page * OPEN_PAGE);
    issues.forEach((issue) => {
      found.set(issue.id, issue);
    });
    if (issues.length < OPEN_PAGE || wanted.every((id) => found.has(id))) {
      break;
    }
  }
  return [...found.values()];
};

export const findClosedIssues = async (
  client: PaperclipClient,
  companyId: string,
  wanted: readonly string[],
  isDeep: boolean,
): Promise<ClosedIssues> => {
  const found = new Map<string, PaperclipIssue>();
  const pages = isDeep ? MAX_CLOSED_PAGES : 1;
  try {
    for (let page = 0; page < pages; page += 1) {
      const { issues, hasMore } = await client.closedIssues(
        companyId,
        CLOSED_PAGE,
        page * CLOSED_PAGE,
      );
      issues.forEach((issue) => {
        found.set(issue.id, issue);
      });
      if (!hasMore || wanted.every((id) => found.has(id))) {
        return { issues: [...found.values()], coverage: 'full' };
      }
    }
    return { issues: [...found.values()], coverage: 'partial' };
  } catch (error) {
    if (!(error instanceof AgentSourceError)) {
      throw error;
    }
    return { issues: [...found.values()], coverage: 'failed' };
  }
};
