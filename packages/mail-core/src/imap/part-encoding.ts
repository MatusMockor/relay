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

export const partEncoding = async (
  client: ImapFlow,
  uid: number,
  section: string,
  cap: ReceiveCap,
): Promise<string | null> => {
  const range = String(uid);
  const fetched = await cap.run(client, SUMMARY_BYTES_PER_MESSAGE, () =>
    client.fetchOne(range, { uid: true, bodyStructure: true }, { uid: true }),
  );
  if (fetched === false || fetched.uid !== uid) {
    return null;
  }
  if (fetched.bodyStructure === undefined) {
    throw new ProviderError(`IMAP BODYSTRUCTURE of UID ${range} was not returned`);
  }
  const node = sectionNode(fetched.bodyStructure, section);
  return node === null ? null : (node.encoding ?? '7bit').toLowerCase();
};
