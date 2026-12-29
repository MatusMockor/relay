import type { MailClient } from '@relay/client';
import { queryKeys } from '@relay/client/react';
import type { Draft, DraftContent, DraftId } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import { trimmedTextOf } from './full-text';
import { showFailure } from './toast-store';

export interface DraftWriter {
  readonly current: () => DraftId | null;
  readonly isSaved: (content: DraftContent) => boolean;
  readonly save: (content: DraftContent) => Promise<DraftId>;
  readonly ensure: (content: () => DraftContent) => Promise<DraftId>;
  readonly remove: () => Promise<void>;
  readonly inTurn: <T>(work: (draftId: DraftId | null) => Promise<T>) => Promise<T>;
}

interface KnownDraft {
  readonly id: DraftId;
  readonly saved: readonly string[];
  readonly tried?: string;
}

const CHANGED_ELSEWHERE =
  'Koncept sa medzitým zmenil na inom zariadení. Ostali oba, tvoj text je v samostatnom koncepte.';

const isOwn = ({ saved, tried }: KnownDraft, stored: Draft): boolean =>
  [...saved, tried].includes(trimmedTextOf(stored));

export const withoutAttachments = ({
  attachments: _attachments,
  ...patch
}: DraftContent): Omit<DraftContent, 'attachments'> => patch;

export const createDraftWriter = (
  client: MailClient,
  queryClient: QueryClient,
  opened: Draft | null,
): DraftWriter => {
  let known: KnownDraft | null =
    opened === null ? null : { id: opened.id, saved: [trimmedTextOf(opened)] };
  let turn: Promise<unknown> = Promise.resolve();
  let running = 0;
  const changeCached = (change: (drafts: Draft[]) => Draft[]): void => {
    queryClient.setQueryData<Draft[]>(queryKeys.drafts(), (drafts) =>
      drafts === undefined ? drafts : change(drafts),
    );
  };
  const remember = (draft: Draft, ...texts: readonly string[]): DraftId => {
    known = { id: draft.id, saved: [trimmedTextOf(draft), ...texts] };
    changeCached((drafts) => [draft, ...drafts.filter((item) => item.id !== draft.id)]);
    return draft.id;
  };
  const inTurn: DraftWriter['inTurn'] = (work) => {
    running += 1;
    const next = turn
      .then(() => work(known?.id ?? null))
      .finally(() => {
        running -= 1;
      });
    turn = next.catch(() => undefined);
    return next;
  };
  const create = async (content: DraftContent): Promise<DraftId> =>
    remember(await client.createDraft({ ...content, attachments: [] }), trimmedTextOf(content));
  const onServer = async ({ id }: KnownDraft): Promise<Draft | undefined> =>
    (await client.listDrafts()).find((draft) => draft.id === id);
  const update = async (draft: KnownDraft, content: DraftContent): Promise<DraftId> => {
    const text = trimmedTextOf(content);
    const stored = await onServer(draft);
    if (stored === undefined) {
      return create(content);
    }
    if (trimmedTextOf(stored) === text) {
      return remember(stored, text);
    }
    if (!isOwn(draft, stored)) {
      const separate = await create(content);
      showFailure(CHANGED_ELSEWHERE);
      return separate;
    }
    known = { id: draft.id, saved: [trimmedTextOf(stored)], tried: text };
    return remember(await client.updateDraft(draft.id, withoutAttachments(content)), text);
  };
  return {
    current: () => known?.id ?? null,
    isSaved: (content) => running === 0 && known?.saved.includes(trimmedTextOf(content)) === true,
    inTurn,
    save: (content) => inTurn(() => (known === null ? create(content) : update(known, content))),
    ensure: (content) => inTurn(async (current) => current ?? create(content())),
    remove: () =>
      inTurn(async () => {
        if (known === null) {
          return;
        }
        const { id } = known;
        const stored = await onServer(known);
        if (stored === undefined || isOwn(known, stored)) {
          await client.deleteDraft(id);
          changeCached((drafts) => drafts.filter((item) => item.id !== id));
        }
        known = null;
      }),
  };
};
