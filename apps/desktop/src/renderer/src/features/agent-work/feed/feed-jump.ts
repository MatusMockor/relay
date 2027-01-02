import { agentWorkKeyOf, type AgentWorkRef } from '@relay/shared';
import { create } from 'zustand';
import { setUi } from '../../../state/ui-store';

export interface FeedJump {
  readonly workKey: string;
  readonly entryId: string;
  readonly serial: number;
}

const useFeedJumpStore = create<{ readonly jump: FeedJump | null }>(() => ({ jump: null }));

export const jumpToEntry = (work: AgentWorkRef, entryId: string): void => {
  setUi({ workDocument: null, rightNarrow: null });
  useFeedJumpStore.setState(({ jump }) => ({
    jump: { workKey: agentWorkKeyOf(work), entryId, serial: (jump?.serial ?? 0) + 1 },
  }));
};

export const useFeedJump = (work: AgentWorkRef): FeedJump | null => {
  const key = agentWorkKeyOf(work);
  return useFeedJumpStore(({ jump }) => (jump?.workKey === key ? jump : null));
};

export const endFeedJump = ({ serial }: FeedJump): void => {
  useFeedJumpStore.setState(({ jump }) => (jump?.serial === serial ? { jump: null } : {}));
};
