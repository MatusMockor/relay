import type { ChatBlock, ChatInline } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { providerImageUrl, safeImageUrl } from '../src/features/messenger/content/image-url';
import { fileBadge, hasPreview } from '../src/features/messenger/files/chat-file-kind';
import { reactionPeople } from '../src/features/messenger/message/reaction-label';
import { hasRichContent } from '../src/features/messenger/message/rich-content';
import { paragraph } from './support/chat-messages';

const FILE = {
  id: 'F1',
  name: 'plagat.png',
  mimeType: 'image/png',
  sizeBytes: 2_000,
  isImage: true,
  externalUrl: null,
};

const inParagraph = (inline: ChatInline): ChatBlock => ({ type: 'paragraph', content: [inline] });

describe('messenger content rules', () => {
  it('accepts only https images', () => {
    expect(safeImageUrl('https://example.com/a.png')).toBe('https://example.com/a.png');
    expect(safeImageUrl('http://example.com/a.png')).toBeNull();
    expect(safeImageUrl('javascript:alert(1)')).toBeNull();
  });

  it('trusts avatars only from hosts of the provider', () => {
    expect(providerImageUrl('slack', 'https://avatars.slack-edge.com/a.png')).not.toBeNull();
    expect(providerImageUrl('slack', 'https://evilslack-edge.com/a.png')).toBeNull();
    expect(providerImageUrl('slack', 'https://slack-edge.com.example.com/a.png')).toBeNull();
  });

  it('previews only raster images stored in the workspace', () => {
    expect(hasPreview(FILE)).toBe(true);
    expect(hasPreview({ ...FILE, mimeType: 'image/svg+xml' })).toBe(false);
    expect(hasPreview({ ...FILE, externalUrl: 'https://example.com/a.png' })).toBe(false);
    expect(hasPreview({ ...FILE, sizeBytes: 24 * 1024 * 1024 })).toBe(false);
    expect(fileBadge({ ...FILE, name: 'bez pripony' })).toBe('SÚBOR');
  });

  it('knows when an edit would lose formatting', () => {
    expect(hasRichContent([paragraph('text')])).toBe(false);
    expect(hasRichContent([{ type: 'code', text: 'x' }])).toBe(true);
    expect(hasRichContent([inParagraph({ type: 'member', memberId: 'U1', label: 'Ja' })])).toBe(
      true,
    );
  });

  it('names the people behind a reaction and counts the unknown ones', () => {
    const names: Readonly<Record<string, string>> = { U1: 'Ja', U2: 'Jana' };
    const reaction = { name: '+1', count: 4, mine: true, memberIds: ['U1', 'U2', 'U9'] };

    expect(reactionPeople(reaction, (id) => names[id] ?? null, 'U1')).toBe('Ty, Jana a ďalší (2)');
  });
});
