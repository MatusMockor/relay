import type { ChatFile, ChatMessage } from '@relay/shared';
import { useState } from 'react';
import { FileChip } from './FileChip';
import { ImageViewer } from './ImageViewer';
import { useImagePreview } from './use-image-preview';

export function ImageFile({
  message,
  file,
}: {
  readonly message: ChatMessage;
  readonly file: ChatFile;
}) {
  const preview = useImagePreview(message, file);
  const [open, setOpen] = useState(false);
  if (preview.kind === 'failed') {
    return <FileChip message={message} file={file} />;
  }
  if (preview.kind === 'loading') {
    return (
      <div className="cm-pic" role="status" aria-label={`Načítavam obrázok ${file.name}`}>
        <span>Načítavam obrázok…</span>
      </div>
    );
  }
  return (
    <>
      <button
        type="button"
        className="cm-pic"
        aria-label={`Zväčšiť obrázok ${file.name}`}
        onClick={() => {
          setOpen(true);
        }}
      >
        <img src={preview.url} alt={file.name} draggable={false} />
      </button>
      {open ? (
        <ImageViewer
          message={message}
          file={file}
          url={preview.url}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
