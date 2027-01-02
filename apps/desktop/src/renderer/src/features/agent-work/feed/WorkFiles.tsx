import { describeError } from '@relay/client';
import type { AgentWorkFile } from '@relay/shared';
import { Icon } from '@relay/ui';
import { useState } from 'react';
import { showToast } from '../../../state/toast-store';
import { formatSize } from '../../attachments/format-size';
import { fileBadge } from '../../messenger/files/chat-file-kind';
import { useOpenedWork } from '../work-context';

interface WorkFileProps {
  readonly file: AgentWorkFile;
}

const sizeOf = ({ size }: AgentWorkFile): string | null =>
  size === null ? null : formatSize(size);

function FileName({ file, note }: WorkFileProps & { readonly note: string | null }) {
  return (
    <>
      <span className="att-ty" aria-hidden="true">
        {fileBadge(file)}
      </span>
      <span className="n">{file.name}</span>
      {note === null ? null : <span className="z">{note}</span>}
    </>
  );
}

function ListedFile({ file }: WorkFileProps) {
  return (
    <li className="att cm-file aw-file" title={file.name}>
      <FileName file={file} note={sizeOf(file)} />
    </li>
  );
}

function OpenableFile({ file }: WorkFileProps) {
  const { work, client } = useOpenedWork();
  const [busy, setBusy] = useState(false);
  const open = () => {
    setBusy(true);
    client
      .openFile(work, file.id)
      .catch((error: unknown) => {
        showToast(`Súbor ${file.name} sa nepodarilo otvoriť: ${describeError(error)}`);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const size = sizeOf(file);
  return (
    <li className="att cm-file">
      <button
        type="button"
        className="att-open"
        aria-label={`Otvoriť ${file.name}${size === null ? '' : `, ${size}`}`}
        title={file.name}
        disabled={busy}
        onClick={open}
      >
        <FileName file={file} note={busy ? 'Otváram…' : size} />
        <Icon name="external" size={14} />
      </button>
    </li>
  );
}

export function WorkFiles({ files }: { readonly files: readonly AgentWorkFile[] }) {
  return files.length === 0 ? null : (
    <ul className="cm-files" aria-label="Prílohy">
      {files.map((file) =>
        file.canOpen ? (
          <OpenableFile key={file.id} file={file} />
        ) : (
          <ListedFile key={file.id} file={file} />
        ),
      )}
    </ul>
  );
}
