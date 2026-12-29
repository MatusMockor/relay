import type { ThreadId } from '@relay/shared';
import { MailClientError } from '../errors';
import type { MailClient } from '../MailClient';
import { newDraftKey } from './demo-compose';
import { removeDraft } from './demo-drafts';
import { run } from './demo-run';
import type { DemoState } from './demo-state';
import { demoIds } from './seed/ids';

export type DemoDraftWrites = () => Promise<void>;

export interface DemoDraftStoreDeps {
  readonly state: DemoState;
  readonly now: () => Date;
  readonly draftsChanged: (...threadIds: readonly (ThreadId | null)[]) => void;
  readonly writes?: DemoDraftWrites;
}

type DraftMethods = Pick<MailClient, 'listDrafts' | 'createDraft' | 'updateDraft' | 'deleteDraft'>;

const acceptingWrites: DemoDraftWrites = () => Promise.resolve();

export const createDemoDraftStore = ({
  state,
  now,
  draftsChanged,
  writes = acceptingWrites,
}: DemoDraftStoreDeps): DraftMethods => ({
  listDrafts: () => Promise.resolve([...state.drafts]),
  createDraft: async (content) => {
    await writes();
    const stamp = now().toISOString();
    const created = {
      ...content,
      attachments: content.attachments ?? [],
      id: demoIds.draft(newDraftKey()),
      createdAt: stamp,
      updatedAt: stamp,
    };
    state.drafts.push(created);
    draftsChanged(created.inReplyToThreadId);
    return created;
  },
  updateDraft: async (draftId, patch) => {
    await writes();
    const previous = state.drafts.find((item) => item.id === draftId);
    if (previous === undefined) {
      throw new MailClientError({ code: 'not_found', message: 'Koncept neexistuje' });
    }
    const next = { ...previous, ...patch, updatedAt: now().toISOString() };
    state.drafts = state.drafts.map((item) => (item.id === draftId ? next : item));
    draftsChanged(previous.inReplyToThreadId, next.inReplyToThreadId);
    return next;
  },
  deleteDraft: (draftId) =>
    run(() => {
      const removed = state.drafts.find((item) => item.id === draftId);
      removeDraft(state, draftId);
      draftsChanged(removed?.inReplyToThreadId ?? null);
    }),
});
