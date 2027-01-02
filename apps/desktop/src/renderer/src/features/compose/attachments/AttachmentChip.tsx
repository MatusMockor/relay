import { Icon } from '@relay/ui';
import type { ComposeAttachment } from './compose-attachment';

export interface AttachmentChipProps {
  readonly kind: ComposeAttachment['kind'];
  readonly name: string;
  readonly status: string;
  readonly error?: string | undefined;
  readonly disabled?: boolean;
  readonly onRemove: () => void;
}

export function AttachmentChip({
  kind,
  name,
  status,
  error,
  disabled = false,
  onRemove,
}: AttachmentChipProps) {
  return (
    <li
      className={`att-chip ${kind}`}
      title={kind === 'failed' ? error : name}
      aria-busy={kind === 'uploading'}
    >
      <Icon name={kind === 'failed' ? 'x' : 'clip'} size={13} />
      <span className="n">{name}</span>
      <span className="z">{status}</span>
      {kind === 'uploading' ? <span className="bar" aria-hidden="true" /> : null}
      <button
        type="button"
        aria-label={`Odstrániť prílohu ${name}`}
        disabled={disabled}
        onClick={onRemove}
      >
        <Icon name="x" />
      </button>
    </li>
  );
}
