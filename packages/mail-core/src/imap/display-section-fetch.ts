import type { ImapFlow } from 'imapflow';
import { type BodyHead, type Sections, SectionsSchema } from './body-text-responses';
import type { DisplayLeaf } from './display-sections';
import type { ReceiveCap } from './receive-cap-strategy';

export interface SectionRequest {
  readonly key: string;
  readonly start: number;
  readonly maxLength: number;
}

export interface PartRead {
  readonly client: ImapFlow;
  readonly head: BodyHead;
  readonly cap: ReceiveCap;
}

export const requestOf = (leaves: readonly DisplayLeaf[]): SectionRequest[] =>
  leaves.map((leaf) => ({ key: leaf.section, start: 0, maxLength: leaf.size + 1 }));

const allowanceOf = (request: readonly SectionRequest[]): number =>
  request.reduce((total, section) => total + section.maxLength, 0);

export const fetchSections = (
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
