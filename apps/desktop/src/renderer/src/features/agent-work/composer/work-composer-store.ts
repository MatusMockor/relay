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

export interface WorkComposerState {
  readonly text: string;
  readonly files: readonly WorkFileDraft[];
  readonly lostFiles: readonly string[];
  readonly note: WorkNote | null;
  readonly replyKey: string | null;
  readonly send: WorkSend;
}

export const EMPTY_WORK_COMPOSER: WorkComposerState = {
  text: '',
  files: [],
  lostFiles: [],
  note: null,
  replyKey: null,
  send: { kind: 'idle' },
};

const isBlank = ({ text, files, lostFiles, note, send }: WorkComposerState): boolean =>
  text === '' &&
  files.length === 0 &&
  lostFiles.length === 0 &&
  note === null &&
  send.kind === 'idle';

const attemptOf = ({ send }: WorkComposerState): WorkAttempt | null =>
  send.kind === 'sending' || send.kind === 'uncertain' ? send.attempt : null;

const draftOf = (state: WorkComposerState): WorkDraft | null =>
  isBlank(state)
    ? null
    : {
        text: state.text,
        fileNames: [...state.lostFiles, ...state.files.map(({ name }) => name)],
        note: state.note,
        attempt: attemptOf(state),
        replyKey: state.replyKey,
      };

const restored = ({ text, fileNames, note, attempt, replyKey }: WorkDraft): WorkComposerState => ({
  text,
  files: [],
  lostFiles: fileNames,
  note,
  replyKey,
  send:
    attempt === null
      ? { kind: 'idle' }
      : { kind: 'uncertain', attempt, uploads: [], message: null, check: 'none' },
});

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
  patchWorkComposer(ref, EMPTY_WORK_COMPOSER);
};

export const useWorkComposer = (ref: AgentWorkRef): WorkComposerState =>
  composers.use(agentWorkKeyOf(ref));

export const resetWorkComposers = composers.reset;

export const reloadWorkComposers = composers.reload;
