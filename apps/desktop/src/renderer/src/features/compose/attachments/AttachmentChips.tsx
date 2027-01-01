import { formatSize } from '../../attachments/format-size';
import { AttachmentChip } from './AttachmentChip';
import { type ComposeAttachment, nameOf, sizeOf } from './compose-attachment';

const stateOf = (item: ComposeAttachment): string => {
  if (item.kind === 'uploading') {
    return 'Nahrávam…';
  }
  if (item.kind === 'failed') {
    return 'Nepodarilo sa nahrať';
  }
  return formatSize(sizeOf(item));
};

export function AttachmentChips({
  items,
  onRemove,
}: {
  readonly items: readonly ComposeAttachment[];
  readonly onRemove: (key: string) => void;
}) {
  if (items.length === 0) {
    return null;
  }
  return (
    <ul className="att-chips" aria-label="Prílohy">
      {items.map((item) => (
        <AttachmentChip
          key={item.key}
          kind={item.kind}
          name={nameOf(item)}
          status={stateOf(item)}
          error={item.kind === 'failed' ? item.error : undefined}
          onRemove={() => {
            onRemove(item.key);
          }}
        />
      ))}
    </ul>
  );
}
