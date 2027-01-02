import type { PaperclipWorkRef } from '@relay/shared/domain';
import { refOfIssue } from './paperclip-task';
import type { PaperclipWorkReads } from './paperclip-work-reads';

const BASE = 'http://paperclip.invalid';
const TASK_PATH = /^(?:\/[A-Za-z][A-Za-z0-9]*)?\/issues\/([A-Za-z0-9-]+)\/?$/;
const IDENTIFIER = /^[A-Z][A-Z0-9]*-[0-9]{1,12}$/;
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

const referenceOf = (path: string): string | null => {
  if (!path.startsWith('/') || !URL.canParse(path, BASE)) {
    return null;
  }
  const url = new URL(path, BASE);
  const reference = url.origin === BASE ? TASK_PATH.exec(url.pathname)?.[1] : undefined;
  if (reference === undefined) {
    return null;
  }
  if (UUID.test(reference)) {
    return reference;
  }
  const identifier = reference.toUpperCase();
  return IDENTIFIER.test(identifier) ? identifier : null;
};

const byIdentifier = async (
  identifier: string,
  reads: PaperclipWorkReads,
): Promise<PaperclipWorkRef | null> => {
  const prefix = identifier.split('-')[0];
  const company = (await reads.companies()).find(
    ({ issuePrefix }) => issuePrefix?.toUpperCase() === prefix,
  );
  if (company === undefined) {
    return null;
  }
  const { results } = await reads.search(company.id, identifier);
  const issue = results.find((result) => result.issue?.identifier === identifier)?.issue;
  return issue ? refOfIssue({ id: issue.id, companyId: company.id }) : null;
};

export const resolveTaskLink = async (
  path: string,
  opened: PaperclipWorkRef,
  reads: PaperclipWorkReads,
): Promise<PaperclipWorkRef | null> => {
  const reference = referenceOf(path);
  if (reference === null) {
    return null;
  }
  if (UUID.test(reference)) {
    return reference.toLowerCase() === opened.issueId.toLowerCase() ? opened : null;
  }
  return byIdentifier(reference, reads);
};
