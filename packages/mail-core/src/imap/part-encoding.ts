import { ProviderError } from '@relay/engine';
import type { ImapFlow, MessageStructureObject } from 'imapflow';
import { SUMMARY_BYTES_PER_MESSAGE } from './budgeted-fetch';
import type { ReceiveCap } from './receive-cap-strategy';

const sectionNode = (
  node: MessageStructureObject,
  section: string,
): MessageStructureObject | null => {
  if ((node.part ?? 'TEXT') === section && !node.type.startsWith('multipart/')) {
    return node;
  }
  for (const child of node.childNodes ?? []) {
    const found = sectionNode(child, section);
    if (found !== null) {
      return found;
    }
  }
  return null;
};

export interface PartShape {
  readonly encoding: string;
  readonly encodedBytes: number;
}

export const partShape = async (
  client: ImapFlow,
  uid: number,
  section: string,
  cap: ReceiveCap,
): Promise<PartShape | null> => {
  const query = { uid: true, bodyStructure: true };
  const fetched = await cap.single(client, { uid, query }, SUMMARY_BYTES_PER_MESSAGE);
  if (fetched === null) {
    return null;
  }
  if (fetched.bodyStructure === undefined) {
    throw new ProviderError(`IMAP BODYSTRUCTURE of UID ${String(uid)} was not returned`);
  }
  const node = sectionNode(fetched.bodyStructure, section);
  if (node === null) {
    return null;
  }
  return { encoding: (node.encoding ?? '7bit').toLowerCase(), encodedBytes: node.size ?? 0 };
};
