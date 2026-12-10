import { missingSubject } from '@relay/client';
import { describe, expect, it } from 'vitest';

describe('missing subject', () => {
  it.each(['', '   ', '\t\n'])('reports a blank subject %j', (subject) => {
    expect(missingSubject(subject)).toBe(true);
  });

  it.each(['Ahoj', '  Porada  ', 'Re: '])('accepts the subject %j', (subject) => {
    expect(missingSubject(subject)).toBe(false);
  });
});
