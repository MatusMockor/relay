import { hasOpenLayer } from '@relay/ui';
import { type MouseEvent, useEffect, useRef } from 'react';
import { useUiStore } from '../../state/ui-store';
import { isControlTarget } from '../keyboard/focus-target';
import { isTyping } from '../keyboard/key-handlers';
import { showRowDetail } from '../mail/navigation';
import type { LayoutModel } from './layout-model';
import { showsRowList } from './row-list';

const SELECTED_ROW = 'main [role="option"][aria-selected="true"]';

const isRowClick = (target: EventTarget): boolean => {
  if (!(target instanceof Element)) {
    return false;
  }
  return target.closest('button, a, [role="option"]')?.getAttribute('role') === 'option';
};

const isPlainEnter = (event: KeyboardEvent): boolean =>
  event.key === 'Enter' &&
  !(event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) &&
  !hasOpenLayer() &&
  !isTyping(event.target) &&
  !isControlTarget(event.target);

export interface RowReveal {
  readonly onClick: (event: MouseEvent) => void;
}

export const useRowReveal = ({
  narrow,
  rightPanel,
}: Pick<LayoutModel, 'narrow' | 'rightPanel'>): RowReveal => {
  const hidden = useRef(false);
  hidden.current = narrow && rightPanel === 0;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!hidden.current || !isPlainEnter(event) || !showsRowList(useUiStore.getState())) {
        return;
      }
      if (document.querySelector(SELECTED_ROW) === null) {
        return;
      }
      event.preventDefault();
      showRowDetail();
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
    };
  }, []);
  return {
    onClick: ({ target }) => {
      if (!narrow || !isRowClick(target) || !showsRowList(useUiStore.getState())) {
        return;
      }
      showRowDetail();
    },
  };
};
