import type { MailClient } from '@relay/client';
import { queryKeys } from '@relay/client/react';
import type { Draft, DraftContent, DraftId } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';

export interface DraftWriter {
  readonly current: () => DraftId | null;
  readonly save: (content: DraftContent) => Promise<DraftId>;
  readonly ensure: (content: () => DraftContent) => Promise<DraftId>;
  readonly remove: () => Promise<void>;
  readonly inTurn: <T>(work: (draftId: DraftId | null) => Promise<T>) => Promise<T>;
}

export const withoutAttachments = ({
  attachments: _attachments,
  ...patch
}: DraftContent): Omit<DraftContent, 'attachments'> => patch;

export const createDraftWriter = (
  client: MailClient,
  queryClient: QueryClient,
  initialId: string | null,
): DraftWriter => {
  let id = initialId as DraftId | null;
  let turn: Promise<unknown> = Promise.resolve();
  const changeCached = (change: (drafts: Draft[]) => Draft[]): void => {
    queryClient.setQueryData<Draft[]>(queryKeys.drafts(), (drafts) =>
      drafts === undefined ? drafts : change(drafts),
    );
  };
  const remember = (draft: Draft): DraftId => {
    id = draft.id;
    changeCached((drafts) => [draft, ...drafts.filter((item) => item.id !== draft.id)]);
    return draft.id;
  };
  const inTurn: DraftWriter['inTurn'] = (work) => {
    const next = turn.then(() => work(id));
    turn = next.catch(() => undefined);
    return next;
  };
  const create = async (content: DraftContent): Promise<DraftId> =>
    remember(await client.createDraft({ ...content, attachments: [] }));
  return {
    current: () => id,
    inTurn,
    save: (content) =>
      inTurn(async (current) =>
        current === null
          ? create(content)
          : remember(await client.updateDraft(current, withoutAttachments(content))),
      ),
    ensure: (content) => inTurn(async (current) => current ?? create(content())),
    remove: () =>
      inTurn(async (current) => {
        if (current === null) {
          return;
        }
        await client.deleteDraft(current);
        id = null;
        changeCached((drafts) => drafts.filter((item) => item.id !== current));
      }),
  };
};
