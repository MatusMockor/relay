import type { ChatFile, ChatMessage } from '@relay/shared';
import { Icon, IconButton, Sheet } from '@relay/ui';
import { createPortal } from 'react-dom';
import { formatSize } from '../../attachments/format-size';
import { FileChip } from './FileChip';

export interface ImageViewerProps {
  readonly message: ChatMessage;
  readonly file: ChatFile;
  readonly url: string;
  readonly onClose: () => void;
}

export function ImageViewer({ message, file, url, onClose }: ImageViewerProps) {
  return createPortal(
    <Sheet label={`Obrázok ${file.name}`} className="att-viewer" onClose={onClose}>
      <header className="av-head">
        <h2 className="av-title">{file.name}</h2>
        <span className="av-meta">{formatSize(file.sizeBytes)}</span>
        <span className="av-gap" />
        <FileChip message={message} file={file} />
        <IconButton label="Zavrieť" shortcut={['Esc']} onClick={onClose}>
          <Icon name="x" />
        </IconButton>
      </header>
      <div className="av-body">
        <img className="av-img" src={url} alt={file.name} />
      </div>
    </Sheet>,
    document.body,
  );
}
