import { describeError } from '@relay/client';
import type { AgentWorkFile } from '@relay/shared';
import { Icon } from '@relay/ui';
import { useState } from 'react';
import { showToast } from '../../../state/toast-store';
import { formatSize } from '../../attachments/format-size';
import { fileBadge } from '../../messenger/files/chat-file-kind';
import { useOpenedWork } from '../work-context';

function WorkFile({ file }: { readonly file: AgentWorkFile }) {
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
  const size = file.size === null ? null : formatSize(file.size);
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
        <span className="att-ty" aria-hidden="true">
          {fileBadge(file)}
        </span>
        <span className="n">{file.name}</span>
        <span className="z">{busy ? 'Otváram…' : size}</span>
        <Icon name="external" size={14} />
      </button>
    </li>
  );
}

export function WorkFiles({ files }: { readonly files: readonly AgentWorkFile[] }) {
  return files.length === 0 ? null : (
    <ul className="cm-files" aria-label="Prílohy">
      {files.map((file) => (
        <WorkFile key={file.id} file={file} />
      ))}
    </ul>
  );
}
