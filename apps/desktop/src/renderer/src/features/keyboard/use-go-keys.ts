import type { SplitEntry } from '@relay/shared';
import { useRef } from 'react';
import { selectFolder } from '../mail/navigation';
import { splitGKey } from '../shell/split-keys';
import { gFolder } from './key-handlers';
import type { KeyStep } from './key-step';

const G_WINDOW_MS = 1_500;

export interface GoKeys {
  readonly arm: () => void;
  readonly step: KeyStep;
}

export const useGoKeys = (splits: readonly SplitEntry[], chat: boolean): GoKeys => {
  const armedAt = useRef(0);
  return {
    arm: () => {
      armedAt.current = Date.now();
    },
    step: (event, claim) => {
      const armed = armedAt.current > 0 && Date.now() - armedAt.current < G_WINDOW_MS;
      armedAt.current = 0;
      if (!armed) {
        return false;
      }
      const key = event.key.toLowerCase();
      const split = splits.find((item) => splitGKey(item, chat)?.toLowerCase() === key);
      const folder =
        gFolder(key, chat) ??
        (split === undefined ? undefined : { kind: 'inbox' as const, splitId: split.id });
      if (folder === undefined && event.key.length > 1) {
        return true;
      }
      claim(() => {
        if (folder !== undefined) {
          selectFolder(folder);
        }
      });
      return true;
    },
  };
};
