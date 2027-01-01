import { type ClipboardEvent, useRef } from 'react';
import { showToast } from '../../../state/toast-store';
import { filesOf } from '../../compose/attachments/attachment-inputs';
import { useFileDrop } from '../../compose/attachments/use-file-drop';
import { useOpenedWork } from '../work-context';
import { patchWorkComposer, workComposerOf } from './work-composer-store';
import { admitFiles } from './work-files';

export const useWorkFiles = (accepts: boolean) => {
  const { work } = useOpenedWork();
  const input = useRef<HTMLInputElement>(null);
  const add = (added: readonly File[]) => {
    if (!accepts || added.length === 0) {
      return;
    }
    const { files, problems } = admitFiles(workComposerOf(work).files, added);
    patchWorkComposer(work, { files });
    if (problems.length > 0) {
      showToast(problems.join(' '));
    }
  };
  const drop = useFileDrop(add);
  return {
    drop: accepts ? drop : null,
    pick: () => {
      input.current?.click();
    },
    remove: (key: string) => {
      patchWorkComposer(work, {
        files: workComposerOf(work).files.filter((file) => file.key !== key),
      });
    },
    onPaste: (event: ClipboardEvent) => {
      const pasted = filesOf(event.clipboardData.files);
      if (pasted.length === 0) {
        return;
      }
      event.preventDefault();
      add(pasted);
    },
    input: (
      <input
        ref={input}
        type="file"
        multiple
        hidden
        aria-hidden="true"
        tabIndex={-1}
        data-testid="work-files"
        onChange={(event) => {
          add(filesOf(event.target.files));
          event.target.value = '';
        }}
      />
    ),
  };
};
