import { messageCountLabel } from '@relay/client/mobile';
import { describe, expect, it } from 'vitest';

describe('thread header', () => {
  it.each([
    [1, '1 mail'],
    [2, '2 maily'],
    [4, '4 maily'],
    [5, '5 mailov'],
  ])('counts %i messages as %s', (count, text) => {
    expect(messageCountLabel(count)).toBe(text);
  });
});
