import type { AgentWorkUpload } from '@relay/shared';
import { Icon } from '@relay/ui';
import { formatSize } from '../../attachments/format-size';
import { removeFile } from './read-files';

export interface FileListProps {
  readonly files: readonly AgentWorkUpload[];
  readonly disabled: boolean;
}

export function FileList({ files, disabled }: FileListProps) {
  if (files.length === 0) {
    return null;
  }
  return (
    <ul className="att-chips" aria-label="Prílohy">
      {files.map(({ name, bytes }, index) => (
        <li key={`${String(index)}-${name}`} className="att-chip" title={name}>
          <Icon name="clip" size={13} />
          <span className="n">{name}</span>
          <span className="z">{formatSize(bytes.byteLength)}</span>
          <button
            type="button"
            aria-label={`Odstrániť prílohu ${name}`}
            disabled={disabled}
            onClick={() => {
              removeFile(index);
            }}
          >
            <Icon name="x" />
          </button>
        </li>
      ))}
    </ul>
  );
}
