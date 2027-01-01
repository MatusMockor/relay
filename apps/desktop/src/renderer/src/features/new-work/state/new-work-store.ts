import type { AgentRun, AgentWorkUpload, LauncherFailure, LauncherRepeatRisk } from '@relay/shared';
import { create } from 'zustand';
import {
  type Attempt,
  emptyDraft,
  type NewWorkDraft,
  readDraft,
  writeDraft,
} from './new-work-draft';

export interface WorkFile extends AgentWorkUpload {
  readonly digest: string;
}

export type WorkCheck =
  | { readonly kind: 'none' }
  | { readonly kind: 'checking' }
  | { readonly kind: 'failed'; readonly message: string }
  | {
      readonly kind: 'done';
      readonly found: readonly AgentRun[];
      readonly repeatRisk?: LauncherRepeatRisk;
    };

export type WorkPhase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'sending'; readonly again: boolean }
  | {
      readonly kind: 'failed';
      readonly message: string;
      readonly reason: LauncherFailure['reason'] | null;
    }
  | { readonly kind: 'uncertain'; readonly message: string | null; readonly check: WorkCheck };

export interface NewWorkState extends NewWorkDraft {
  readonly files: readonly WorkFile[];
  readonly readingFiles: boolean;
  readonly phase: WorkPhase;
}

const IDLE: WorkPhase = { kind: 'idle' };

export const UNCHECKED: WorkCheck = { kind: 'none' };

const restored = (): NewWorkState => {
  const draft = readDraft();
  return {
    ...draft,
    files: [],
    readingFiles: false,
    phase: draft.attempt === null ? IDLE : { kind: 'uncertain', message: null, check: UNCHECKED },
  };
};

export const useNewWorkStore = create<NewWorkState>(restored);

useNewWorkStore.subscribe((state, previous) => {
  const isSame =
    state.text === previous.text &&
    state.writingId === previous.writingId &&
    state.attempt === previous.attempt;
  if (!isSame) {
    writeDraft(state);
  }
});

export const newWork = (): NewWorkState => useNewWorkStore.getState();

export const isLocked = ({ phase }: Pick<NewWorkState, 'phase'>): boolean =>
  phase.kind === 'sending' || phase.kind === 'uncertain';

export const writeText = (text: string): void => {
  if (isLocked(newWork())) {
    return;
  }
  useNewWorkStore.setState({ text, writingId: crypto.randomUUID(), phase: IDLE });
};

export const setFiles = (files: readonly WorkFile[]): void => {
  if (isLocked(newWork())) {
    return;
  }
  useNewWorkStore.setState({ files });
};

export const restoreFiles = (files: readonly WorkFile[]): void => {
  if (newWork().phase.kind === 'uncertain') {
    useNewWorkStore.setState({ files });
  }
};

export const setReadingFiles = (readingFiles: boolean): void => {
  useNewWorkStore.setState({ readingFiles });
};

export const isReadyToSend = (state: NewWorkState, maxLength: number): boolean =>
  !isLocked(state) &&
  !state.readingFiles &&
  state.text.trim() !== '' &&
  state.text.length <= maxLength;

export const beginAttempt = (attempt: Attempt): void => {
  useNewWorkStore.setState({ attempt, phase: { kind: 'sending', again: false } });
};

export const repeatAttempt = (): void => {
  useNewWorkStore.setState({ phase: { kind: 'sending', again: true } });
};

export const failAttempt = (
  message: string,
  reason: LauncherFailure['reason'] | null = null,
): void => {
  useNewWorkStore.setState({ attempt: null, phase: { kind: 'failed', message, reason } });
};

export const dismissFailure = (): void => {
  if (newWork().phase.kind === 'failed') {
    useNewWorkStore.setState({ phase: IDLE });
  }
};

export const doubtAttempt = (message: string | null, check: WorkCheck = UNCHECKED): void => {
  useNewWorkStore.setState({ phase: { kind: 'uncertain', message, check } });
};

export const showCheck = (check: WorkCheck): void => {
  const { phase } = newWork();
  if (phase.kind === 'uncertain') {
    useNewWorkStore.setState({ phase: { ...phase, check } });
  }
};

export const finishWriting = (): void => {
  useNewWorkStore.setState({ ...emptyDraft(), files: [], phase: IDLE });
};

export const startAnew = (): void => {
  useNewWorkStore.setState({ writingId: crypto.randomUUID(), attempt: null, phase: IDLE });
};

export const reloadNewWork = (): void => {
  useNewWorkStore.setState(restored());
};
