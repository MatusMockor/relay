import { describe, expect, it } from 'vitest';
import { ChatCustomEmojiSchema } from '../src/domain';

const accepts = (url: string): boolean =>
  ChatCustomEmojiSchema.safeParse({ connectionId: 'slack_T1_U1', name: 'parrot', url }).success;

describe('ChatCustomEmojiSchema', () => {
  it.each(['https://emoji.test/parrot.gif', 'alias:thumbsup', 'alias:+1'])('accepts %s', (url) => {
    expect(accepts(url)).toBe(true);
  });

  it.each(['alias:', 'alias:a b', 'alias:a:b', 'javascript:alert(1)', 'data:text/html,x', ''])(
    'rejects %j',
    (url) => {
      expect(accepts(url)).toBe(false);
    },
  );
});
