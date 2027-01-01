import { ChatReferenceSchema } from '@relay/shared';
import { z } from 'zod';
import { type DraftStorage, localDrafts } from './keyed-drafts';

const DRAFTS_KEY = 'relay.chat.drafts';

const MentionSchema = z.object({
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  reference: ChatReferenceSchema,
});

const ComposerDraftSchema = z
  .object({
    text: z.string().min(1),
    mentions: z.array(MentionSchema),
    alsoInChannel: z.boolean(),
    uncertain: z.boolean(),
  })
  .refine(({ text, mentions }) =>
    mentions.every(
      ({ start, end }, index) =>
        start >= (mentions[index - 1]?.end ?? 0) && start < end && end <= text.length,
    ),
  );

export type ComposerDraft = Readonly<z.infer<typeof ComposerDraftSchema>>;

export const localComposerDrafts: DraftStorage<ComposerDraft> = localDrafts(
  DRAFTS_KEY,
  ComposerDraftSchema,
);
