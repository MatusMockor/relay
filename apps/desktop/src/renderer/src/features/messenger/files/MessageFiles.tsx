import type { ChatMessage } from '@relay/shared';
import { hasPreview } from './chat-file-kind';
import { FileChip } from './FileChip';
import { ImageFile } from './ImageFile';

export function MessageFiles({ message }: { readonly message: ChatMessage }) {
  if (message.files.length === 0) {
    return null;
  }
  return (
    <ul className="cm-files" aria-label="Súbory">
      {message.files.map((file) => (
        <li key={file.id}>
          {hasPreview(file) ? (
            <ImageFile message={message} file={file} />
          ) : (
            <FileChip message={message} file={file} />
          )}
        </li>
      ))}
    </ul>
  );
}
