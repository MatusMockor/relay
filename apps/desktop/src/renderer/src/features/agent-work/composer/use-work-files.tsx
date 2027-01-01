import { type ClipboardEvent, useRef } from 'react';
import { showToast } from '../../../state/toast-store';
import { filesOf } from '../../compose/attachments/attachment-inputs';
import { useFileDrop } from '../../compose/attachments/use-file-drop';
import { useOpenedWork } from '../work-context';
import { takeBackFiles } from './take-back-files';
import { patchWorkComposer, workComposerOf } from './work-composer-store';
import { admitFiles } from './work-files';

export type FilesMode = 'add' | 'takeBack' | 'closed';

const tell = (problems: readonly string[]): void => {
  if (problems.length > 0) {
    showToast(problems.join(' '));
  }
};

export const useWorkFiles = (mode: FilesMode) => {
  const { work } = useOpenedWork();
  const input = useRef<HTMLInputElement>(null);
  const add = (added: readonly File[]) => {
    if (mode === 'closed' || added.length === 0) {
      return;
    }
    if (mode === 'takeBack') {
      void takeBackFiles(work, added).then(tell);
      return;
    }
    const { files, problems } = admitFiles(workComposerOf(work).files, added, work.source);
    patchWorkComposer(work, { files });
    tell(problems);
  };
  const drop = useFileDrop(add);
  return {
    drop: mode === 'closed' ? null : drop,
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
