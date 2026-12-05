import type { RemoteBodyText } from '@relay/engine';
import type { ImapFlow } from 'imapflow';
import { firstMessageId } from '../parser/message-ids';
import {
  type BodyHead,
  safeDisplayStructure,
  sectionOf,
  type Sections,
  SectionsSchema,
  type StructureNode,
} from './body-text-responses';
import { displayMime } from './display-mime';
import {
  declaredBytes,
  type DisplayGroup,
  type DisplayLeaf,
  type DisplaySelection,
  displaySelection,
  MAX_REQUIRED_LEAVES,
} from './display-sections';
import {
  MAX_HEADER_BYTES,
  MAX_MESSAGE_HEADER_BYTES,
  PartCollector,
} from './display-part-collector';
import { whenCapExceeded } from './receive-cap-errors';
import type { ReceiveCap } from './receive-cap-strategy';

interface SectionRequest {
  readonly key: string;
  readonly start: number;
  readonly maxLength: number;
}

export interface PartRead {
  readonly client: ImapFlow;
  readonly head: BodyHead;
  readonly cap: ReceiveCap;
}

const requestOf = (leaves: readonly DisplayLeaf[]): SectionRequest[] =>
  leaves.map((leaf) => ({ key: leaf.section, start: 0, maxLength: leaf.size + 1 }));

const allowanceOf = (request: readonly SectionRequest[]): number =>
  request.reduce((total, section) => total + section.maxLength, 0);

const groupAllowance = (group: DisplayGroup): number =>
  declaredBytes(group.leaves) + group.leaves.length;

const fetchSections = (
  { client, head, cap }: PartRead,
  bodyParts: readonly SectionRequest[],
): Promise<Sections | null> =>
  cap.run(client, allowanceOf(bodyParts), async () => {
    const fetched = await client.fetchOne(
      String(head.uid),
      { uid: true, bodyParts: [...bodyParts] },
      { uid: true },
    );
    const parsed = SectionsSchema.safeParse(fetched);
    return parsed.success && parsed.data.uid === head.uid ? parsed.data : null;
  });

const readRequired = async (
  read: PartRead,
  leaves: readonly DisplayLeaf[],
  collector: PartCollector,
): Promise<boolean> => {
  const header = { key: 'HEADER', start: 0, maxLength: MAX_HEADER_BYTES + 1 };
  const sections = await fetchSections(read, [header, ...requestOf(leaves)]);
  if (sections === null) {
    return false;
  }
  return collector.header(sections.headers ?? null) && collector.required(sections, leaves);
};

const readOptional = async (
  read: PartRead,
  group: DisplayGroup,
  collector: PartCollector,
): Promise<void> => {
  const header =
    group.headerSection === null
      ? []
      : [{ key: group.headerSection, start: 0, maxLength: MAX_MESSAGE_HEADER_BYTES + 1 }];
  const sections = await fetchSections(read, [...header, ...requestOf(group.leaves)]).catch(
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

export const tooLarge = (head: BodyHead, bytes: number): RemoteBodyText => ({
  kind: 'too_large',
  messageIdHeader: firstMessageId(head.envelope?.messageId),
  bytes,
});

const collectParts = async (
  read: PartRead,
  structure: StructureNode,
  selection: DisplaySelection,
  maxBytes: number,
): Promise<RemoteBodyText> => {
  const collector = new PartCollector(maxBytes);
  const required = await readRequired(read, selection.required, collector);
  if (collector.oversized()) {
    return tooLarge(read.head, collector.bytes());
  }
  if (!required) {
    return { kind: 'incomplete', bytes: collector.bytes() };
  }
  for (const group of selection.optional) {
    if (collector.fits(groupAllowance(group))) {
      await readOptional(read, group, collector);
    }
  }
  return {
    kind: 'parts',
    source: displayMime(structure, collector.content()),
    complete: collector.complete(),
    bytes: collector.bytes(),
  };
};

export const readDisplayParts = async (
  read: PartRead,
  maxBytes: number,
): Promise<RemoteBodyText> => {
  const structure = safeDisplayStructure(read.head.bodyStructure);
  if (structure === null) {
    return { kind: 'incomplete', bytes: 0 };
  }
  const selection = displaySelection(structure);
  const { required } = selection;
  if (required.length > MAX_REQUIRED_LEAVES || declaredBytes(required) > maxBytes) {
    return tooLarge(read.head, 0);
  }
  return whenCapExceeded(collectParts(read, structure, selection, maxBytes), () =>
    tooLarge(read.head, 0),
  );
};
