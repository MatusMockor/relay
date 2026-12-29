import { ChatReferenceSchema } from '@relay/shared';
import { z } from 'zod';
import { readStored, writeStored } from '../../emoji/stored-value';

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
export type ComposerDrafts = Readonly<Record<string, ComposerDraft>>;

export interface ComposerDraftStorage {
  read(): ComposerDrafts;
  write(drafts: ComposerDrafts): void;
}

const StoredSchema = z.record(z.string(), z.unknown());

export const localComposerDrafts: ComposerDraftStorage = {
  read: () =>
    Object.fromEntries(
      Object.entries(readStored(DRAFTS_KEY, StoredSchema, {})).flatMap(([key, value]) => {
        const parsed = ComposerDraftSchema.safeParse(value);
        return parsed.success ? [[key, parsed.data]] : [];
      }),
    ),
  write: (drafts) => {
    writeStored(DRAFTS_KEY, drafts);
  },
};
