import { formatSize } from '../../attachments/format-size';
import { AttachmentChip } from '../../compose/attachments/AttachmentChip';
import type { WorkFileDraft } from './work-files';

export interface WorkFileChipsProps {
  readonly files: readonly WorkFileDraft[];
  readonly disabled: boolean;
  readonly onRemove: (key: string) => void;
}

export function WorkFileChips({ files, disabled, onRemove }: WorkFileChipsProps) {
  return files.length === 0 ? null : (
    <ul className="att-chips aw-chips" aria-label="Prílohy">
      {files.map(({ key, name, content }) => (
        <AttachmentChip
          key={key}
          kind="ready"
          name={name}
          status={formatSize(content.size)}
          disabled={disabled}
          onRemove={() => {
            onRemove(key);
          }}
        />
      ))}
    </ul>
  );
}
