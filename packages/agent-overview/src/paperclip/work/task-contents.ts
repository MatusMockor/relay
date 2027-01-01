import type { AgentWorkDocument, AgentWorkUpload, PaperclipWorkRef } from '@relay/shared/domain';
import { toIso } from '../../core/timestamp';
import { AgentWorkError } from '../../work/agent-work-error';
import type { PaperclipWorkReads } from './paperclip-work-reads';
import { notFound } from './paperclip-work-refusal';

const DOCUMENT_KEY = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const NO_DOCUMENT = 'Dokument v Paperclipe neexistuje.';
const NO_FILE = 'Príloha v Paperclipe už neexistuje.';

const explained = async <Value>(reading: Promise<Value>, message: string): Promise<Value> => {
  try {
    return await reading;
  } catch (error) {
    if (error instanceof AgentWorkError && error.reason === 'notFound') {
      throw notFound(message);
    }
    throw error;
  }
};

export const readDocument = async (
  reads: PaperclipWorkReads,
  { issueId }: PaperclipWorkRef,
  key: string,
): Promise<AgentWorkDocument> => {
  if (!DOCUMENT_KEY.test(key)) {
    throw notFound(NO_DOCUMENT);
  }
  const { title, body, updatedAt } = await explained(reads.document(issueId, key), NO_DOCUMENT);
  return { title: title?.trim() ? title : key, markdown: body, at: toIso(updatedAt) };
};

export const readFile = async (
  reads: PaperclipWorkReads,
  { issueId }: PaperclipWorkRef,
  fileId: string,
): Promise<AgentWorkUpload> => {
  const file = (await reads.attachments(issueId)).find(({ id }) => id === fileId);
  if (file === undefined) {
    throw notFound(NO_FILE);
  }
  return explained(reads.content(file), NO_FILE);
};
