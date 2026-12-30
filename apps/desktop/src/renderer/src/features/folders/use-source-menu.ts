import { describeError } from '@relay/client';
import type { ContextMenuItem, SourceKey } from '@relay/shared';
import type { MouseEvent } from 'react';
import { useSetSourceHidden } from '../../data/hooks/use-source-visibility';
import { showToast } from '../../state/toast-store';
import { useContextMenu } from '../context-menu/use-context-menu';
import { useHideNote } from '../discord-launch/use-hide-note';
import { SOURCE_LABEL } from '../sources/source-names';

const HIDE_ID = 'hide-source';
const NOTE_TOAST_MS = 10_000;

export interface SourceMenuAction {
  readonly id: string;
  readonly label: string;
  readonly run: () => void;
}

export type SourceMenu = (
  source: SourceKey,
  actions?: readonly SourceMenuAction[],
) => (event: MouseEvent) => void;

const itemOf = (id: string, label: string): ContextMenuItem => ({
  type: 'item',
  id,
  label,
  enabled: true,
});

const itemsOf = (actions: readonly SourceMenuAction[]): ContextMenuItem[] => [
  ...actions.map(({ id, label }) => itemOf(id, label)),
  itemOf(HIDE_ID, 'Skryť zdroj'),
];

export const useSourceMenu = (): SourceMenu => {
  const showMenu = useContextMenu();
  const hideNote = useHideNote();
  const { mutateAsync } = useSetSourceHidden();
  const setHidden = async (source: SourceKey, hidden: boolean): Promise<boolean> => {
    try {
      await mutateAsync({ source, hidden });
      return true;
    } catch (error) {
      showToast(describeError(error));
      return false;
    }
  };
  const hide = async (source: SourceKey): Promise<void> => {
    const note = await hideNote(source);
    if (!(await setHidden(source, true))) {
      return;
    }
    const hidden = `${SOURCE_LABEL[source]}: zdroj je skrytý. Vrátiš ho cez Spravovať zdroje.`;
    showToast(note === null ? hidden : `${hidden} ${note}`, {
      ...(note === null ? {} : { ms: NOTE_TOAST_MS }),
      undo: () => {
        void setHidden(source, false);
      },
    });
  };
  return (source, actions = []) =>
    (event) => {
      void showMenu(event, itemsOf(actions)).then((id) => {
        if (id === HIDE_ID) {
          void hide(source);
          return;
        }
        actions.find((action) => action.id === id)?.run();
      });
    };
};
