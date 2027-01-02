import { Icon, IconButton } from '@relay/ui';
import { useRef, useState } from 'react';
import { filesOf } from '../../compose/attachments/attachment-inputs';
import { isLocked, useNewWorkStore } from '../state/new-work-store';
import { FileList } from './FileList';
import { addFiles } from './read-files';
import { missingFiles } from './sent-files';

export function WorkFiles() {
  const files = useNewWorkStore((state) => state.files);
  const reading = useNewWorkStore((state) => state.readingFiles);
  const locked = useNewWorkStore(isLocked);
  const closed = useNewWorkStore((state) => isLocked(state) && missingFiles(state).length === 0);
  const input = useRef<HTMLInputElement>(null);
  const [problems, setProblems] = useState<readonly string[]>([]);
  return (
    <div className="nw-files">
      <IconButton
        label="Priložiť súbor"
        disabled={closed || reading}
        onClick={() => {
          input.current?.click();
        }}
      >
        <Icon name="clip" />
      </IconButton>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          const picked = filesOf(event.target.files);
          event.target.value = '';
          void addFiles(picked).then(setProblems);
        }}
      />
      <FileList files={files} disabled={locked} />
      {problems.length === 0 ? null : (
        <p className="nw-bad" role="alert">
          {problems.join(' ')}
        </p>
      )}
    </div>
  );
}
