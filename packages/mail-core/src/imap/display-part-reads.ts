import type { RemoteBodyText } from '@relay/engine';
import type { ImapFlow } from 'imapflow';
import { firstMessageId } from '../parser/message-ids';
import {
  type BodyHead,
  safeDisplayStructure,
  sectionOf,
  type Sections,
  SectionsSchema,
} from './body-text-responses';
import { displayMime } from './display-mime';
import {
  declaredBytes,
  type DisplayGroup,
  type DisplayLeaf,
  displaySelection,
  MAX_REQUIRED_LEAVES,
} from './display-sections';
import {
  MAX_HEADER_BYTES,
  MAX_MESSAGE_HEADER_BYTES,
  PartCollector,
} from './display-part-collector';

const requestOf = (leaves: readonly DisplayLeaf[]) =>
  leaves.map((leaf) => ({ key: leaf.section, start: 0, maxLength: leaf.size + 1 }));

const groupAllowance = (group: DisplayGroup): number =>
  declaredBytes(group.leaves) + group.leaves.length;

const fetchSections = async (
  client: ImapFlow,
  uid: number,
  bodyParts: readonly { key: string; start: number; maxLength: number }[],
): Promise<Sections | null> => {
  const fetched = await client.fetchOne(
    String(uid),
    { uid: true, bodyParts: [...bodyParts] },
    {
      uid: true,
    },
  );
  const parsed = SectionsSchema.safeParse(fetched);
  return parsed.success && parsed.data.uid === uid ? parsed.data : null;
};

const readRequired = async (
  client: ImapFlow,
  head: BodyHead,
  leaves: readonly DisplayLeaf[],
  collector: PartCollector,
): Promise<boolean> => {
  const header = { key: 'HEADER', start: 0, maxLength: MAX_HEADER_BYTES + 1 };
  const sections = await fetchSections(client, head.uid, [header, ...requestOf(leaves)]);
  if (sections === null) {
    return false;
  }
  return collector.header(sections.headers ?? null) && collector.required(sections, leaves);
};

const readOptional = async (
  client: ImapFlow,
  uid: number,
  group: DisplayGroup,
  collector: PartCollector,
): Promise<void> => {
  const header =
    group.headerSection === null
      ? []
      : [{ key: group.headerSection, start: 0, maxLength: MAX_MESSAGE_HEADER_BYTES + 1 }];
  const sections = await fetchSections(client, uid, [...header, ...requestOf(group.leaves)]).catch(
    () => null,
  );
  if (sections === null) {
    collector.missed();
    return;
  }
  const messageHeader =
    group.headerSection === null ? null : sectionOf(sections, group.headerSection);
  collector.optional(sections, group, messageHeader);
};

const tooLarge = (head: BodyHead, bytes: number): RemoteBodyText => ({
  kind: 'too_large',
  messageIdHeader: firstMessageId(head.envelope?.messageId),
  bytes,
});

export const readDisplayParts = async (
  client: ImapFlow,
  head: BodyHead,
  maxBytes: number,
): Promise<RemoteBodyText> => {
  const structure = safeDisplayStructure(head.bodyStructure);
  if (structure === null) {
    return { kind: 'incomplete', bytes: 0 };
  }
  const selection = displaySelection(structure);
  const { required } = selection;
  if (required.length > MAX_REQUIRED_LEAVES || declaredBytes(required) > maxBytes) {
    return tooLarge(head, 0);
  }
  const collector = new PartCollector(maxBytes);
  const read = await readRequired(client, head, required, collector);
  if (collector.oversized()) {
    return tooLarge(head, collector.bytes());
  }
  if (!read) {
    return { kind: 'incomplete', bytes: collector.bytes() };
  }
  for (const group of selection.optional) {
    if (collector.fits(groupAllowance(group))) {
      await readOptional(client, head.uid, group, collector);
    }
  }
  return {
    kind: 'parts',
    source: displayMime(structure, collector.content()),
    complete: collector.complete(),
    bytes: collector.bytes(),
  };
};
