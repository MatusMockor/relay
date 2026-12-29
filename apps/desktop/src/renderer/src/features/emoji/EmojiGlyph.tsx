import type { CustomEmoji } from './custom-emoji';
import { emojiFor } from './emoji-for';
import './emoji.css';

export interface EmojiGlyphProps {
  readonly name: string;
  readonly customEmoji: readonly CustomEmoji[];
  readonly skinTone?: number | null;
}

export function EmojiGlyph({ name, customEmoji, skinTone }: EmojiGlyphProps) {
  const emoji = emojiFor(name, customEmoji, skinTone);
  if (emoji.kind === 'image') {
    return <img className="emj" src={emoji.url} alt={`:${name}:`} draggable={false} />;
  }
  if (emoji.kind === 'character') {
    return <span className="emj">{emoji.character}</span>;
  }
  return <>{`:${name}:`}</>;
}
