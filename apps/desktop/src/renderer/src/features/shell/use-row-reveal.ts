import { useRef } from 'react';
import { type UiState, useUiStore } from '../../state/ui-store';
import { showRowDetail } from '../mail/navigation';

const selectedRow = ({ folder, nextKey, agentRunKey }: UiState): string | null => {
  if (folder.kind === 'next') {
    return nextKey;
  }
  return folder.kind === 'agents' ? agentRunKey : null;
};

export interface RowReveal {
  readonly onClickCapture: () => void;
  readonly onClick: () => void;
}

export const useRowReveal = (narrow: boolean): RowReveal => {
  const before = useRef<string | null>(null);
  return {
    onClickCapture: () => {
      before.current = selectedRow(useUiStore.getState());
    },
    onClick: () => {
      const after = selectedRow(useUiStore.getState());
      if (!narrow || after === null || after === before.current) {
        return;
      }
      showRowDetail();
    },
  };
};
