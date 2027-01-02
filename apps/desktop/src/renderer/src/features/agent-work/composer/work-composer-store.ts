import { type AgentWorkRef, agentWorkKeyOf } from '@relay/shared';
import { createDraftStore } from '../../messenger/state/keyed-drafts';
import type { WorkFile } from '../../sent-files/sent-files';
import { localWorkDrafts, type WorkAttempt, type WorkDraft, type WorkNote } from './work-drafts';
import type { WorkFileDraft } from './work-files';

export type WorkSend =
  | { readonly kind: 'idle' }
  | { readonly kind: 'sending'; readonly attempt: WorkAttempt | null }
  | {
      readonly kind: 'uncertain';
      readonly attempt: WorkAttempt;
      readonly uploads: readonly WorkFile[];
      readonly message: string | null;
      readonly check: 'none' | 'checking' | 'missing' | 'gone' | 'failed';
    }
  | { readonly kind: 'failed'; readonly message: string };

export interface MessageDraft {
  readonly text: string;
  readonly files: readonly WorkFileDraft[];
  readonly lostFiles: readonly string[];
  readonly replyKey: string | null;
}

export interface WorkComposerState extends MessageDraft {
  readonly note: WorkNote | null;
  readonly aside: MessageDraft | null;
  readonly reasons: Readonly<Record<string, string>>;
  readonly send: WorkSend;
}

export const EMPTY_WORK_COMPOSER: WorkComposerState = {
  text: '',
  files: [],
  lostFiles: [],
  note: null,
  aside: null,
  reasons: {},
  replyKey: null,
  send: { kind: 'idle' },
};

const isBlank = ({
  text,
  files,
  lostFiles,
  note,
  aside,
  reasons,
  send,
}: WorkComposerState): boolean =>
  text === '' &&
  files.length === 0 &&
  lostFiles.length === 0 &&
  note === null &&
  aside === null &&
  Object.keys(reasons).length === 0 &&
  send.kind === 'idle';

const attemptOf = ({ send }: WorkComposerState): WorkAttempt | null =>
  send.kind === 'sending' || send.kind === 'uncertain' ? send.attempt : null;

const namesOf = ({ lostFiles, files }: MessageDraft): string[] => [
  ...lostFiles,
  ...files.map(({ name }) => name),
];

const draftOf = (state: WorkComposerState): WorkDraft | null =>
  isBlank(state)
    ? null
    : {
        text: state.text,
        fileNames: namesOf(state),
        note: state.note,
        attempt: attemptOf(state),
        replyKey: state.replyKey,
        aside:
          state.aside === null
            ? null
            : {
                text: state.aside.text,
                fileNames: namesOf(state.aside),
                replyKey: state.aside.replyKey,
              },
        reasons: state.reasons,
      };

const asideOf = ({ note, aside, fileNames }: WorkDraft): WorkDraft['aside'] =>
  aside ??
  (note === null || fileNames.length === 0 ? null : { text: '', fileNames, replyKey: null });

const messageIn = ({
  text,
  fileNames,
  replyKey,
}: NonNullable<WorkDraft['aside']>): MessageDraft => ({
  text,
  files: [],
  lostFiles: fileNames,
  replyKey,
});

const restored = (draft: WorkDraft): WorkComposerState => {
  const { note, attempt, reasons } = draft;
  const aside = asideOf(draft);
  return {
    ...messageIn(note === null ? draft : { ...draft, fileNames: [] }),
    note,
    aside: aside === null ? null : messageIn(aside),
    reasons,
    send:
      attempt === null
        ? { kind: 'idle' }
        : { kind: 'uncertain', attempt, uploads: [], message: null, check: 'none' },
  };
};

const composers = createDraftStore<WorkComposerState, WorkDraft>({
  empty: EMPTY_WORK_COMPOSER,
  storage: localWorkDrafts,
  isBlank,
  toDraft: draftOf,
  fromDraft: restored,
});

export const workComposerOf = (ref: AgentWorkRef): WorkComposerState =>
  composers.of(agentWorkKeyOf(ref));

export const patchWorkComposer = (ref: AgentWorkRef, patch: Partial<WorkComposerState>): void => {
  composers.patch(agentWorkKeyOf(ref), patch);
};

export const clearWorkComposer = (ref: AgentWorkRef): void => {
  const { reasons } = workComposerOf(ref);
  patchWorkComposer(ref, { ...EMPTY_WORK_COMPOSER, reasons });
};

export const useWorkComposer = (ref: AgentWorkRef): WorkComposerState =>
  composers.use(agentWorkKeyOf(ref));

export const resetWorkComposers = composers.reset;

export const reloadWorkComposers = composers.reload;
