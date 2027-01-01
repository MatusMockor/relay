import {
  type AgentWorkDetail,
  type AgentWorkEntry,
  type AgentWorkEvent,
  type AgentWorkPage,
  type AgentWorkProblem,
  withAgentWorkEntry,
} from '@relay/shared';

export interface WorkState {
  readonly detail: AgentWorkDetail | null;
  readonly problem: AgentWorkProblem | null;
  readonly earlier: 'idle' | 'loading' | 'failed';
}

export const NOT_READ: WorkState = { detail: null, problem: null, earlier: 'idle' };

const withEarlier = (known: AgentWorkDetail | null, detail: AgentWorkDetail): AgentWorkDetail => {
  const first = detail.entries[0];
  if (known === null || first === undefined || !detail.hasEarlier) {
    return detail;
  }
  const joint = known.entries.findIndex(({ id }) => id === first.id);
  return joint <= 0
    ? detail
    : {
        ...detail,
        entries: [...known.entries.slice(0, joint), ...detail.entries],
        hasEarlier: known.hasEarlier,
      };
};

export const applyWorkEvent = (state: WorkState, event: AgentWorkEvent): WorkState => {
  if (event.type === 'detail') {
    return { ...state, detail: withEarlier(state.detail, event.detail), problem: null };
  }
  if (event.type === 'problem') {
    return { ...state, problem: event.problem };
  }
  if (event.type === 'recovered') {
    return { ...state, problem: null };
  }
  return state.detail === null
    ? state
    : {
        ...state,
        detail: {
          ...state.detail,
          entries: withAgentWorkEntry(state.detail.entries, event.entry),
        },
      };
};

const unknownIn =
  (known: readonly AgentWorkEntry[]) =>
  ({ id }: AgentWorkEntry): boolean =>
    !known.some((entry) => entry.id === id);

export const applyEarlierPage = (
  state: WorkState,
  before: string,
  page: AgentWorkPage,
): WorkState => {
  const { detail } = state;
  if (detail?.entries[0]?.id !== before) {
    return { ...state, earlier: 'idle' };
  }
  return {
    ...state,
    earlier: 'idle',
    detail: {
      ...detail,
      entries: [...page.entries.filter(unknownIn(detail.entries)), ...detail.entries],
      hasEarlier: page.hasEarlier,
    },
  };
};
