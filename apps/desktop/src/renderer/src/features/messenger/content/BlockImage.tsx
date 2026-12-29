import type { ChatBlock } from '@relay/shared';
import { Icon } from '@relay/ui';
import { useState } from 'react';
import { safeImageUrl } from './image-url';

export type ImageBlock = Extract<ChatBlock, { type: 'image' }>;

export function BlockImage({ block }: { readonly block: ImageBlock }) {
  const [approved, setApproved] = useState<string | null>(null);
  const url = safeImageUrl(block.url);
  const name = block.alt === '' ? 'Obrázok' : block.alt;
  if (url === null) {
    return <p className="cm-note">{`${name} - nedá sa zobraziť`}</p>;
  }
  if (approved !== url) {
    return (
      <button
        type="button"
        className="cm-img-ask"
        title={`Obrázok sa načíta z ${new URL(url).host}`}
        onClick={() => {
          setApproved(url);
        }}
      >
        <Icon name="image" size={14} />
        <span className="n">{name}</span>
        <b>Zobraziť obrázok</b>
      </button>
    );
  }
  return (
    <img
      className="cm-img"
      src={url}
      alt={block.alt}
      referrerPolicy="no-referrer"
      draggable={false}
    />
  );
}
