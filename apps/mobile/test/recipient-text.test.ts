import { parseRecipients } from '@relay/client';
import { describe, expect, it } from 'vitest';
import { splitRecipientText } from '../src/compose/recipient-text';

describe('recipient text', () => {
  it.each([
    ['', '', ''],
    ['a@b.sk', '', 'a@b.sk'],
    ['a@b.sk,', 'a@b.sk', ''],
    ['a@b.sk; ', 'a@b.sk', ''],
    ['a@b.sk, Jana <jana@b.sk>', 'a@b.sk', 'Jana <jana@b.sk>'],
    ['a@b.sk\r\nc@d.sk\nJana ', 'a@b.sk\r\nc@d.sk', 'Jana '],
    ['"Kováč, Ján" <jan@b.sk>', '', '"Kováč, Ján" <jan@b.sk>'],
    ['"Kováč, Ján" <jan@b.sk>;', '"Kováč, Ján" <jan@b.sk>', ''],
    ['Jana <a@b.sk,', '', 'Jana <a@b.sk,'],
  ])('splits %j', (text, finished, rest) => {
    expect(splitRecipientText(text)).toEqual({ finished, rest });
  });

  it('splits only where the shared parser splits', () => {
    const parts = ['"', '<', '>', ',', ';', '\n', 'a@b.sk', ' '];
    const texts = parts.flatMap((a) =>
      parts.flatMap((b) => parts.flatMap((c) => parts.map((d) => `x${a}${b}${c}${d}y@z.sk`))),
    );
    expect(texts).toHaveLength(4_096);
    texts.forEach((text) => {
      const { finished, rest } = splitRecipientText(text);
      expect([...parseRecipients(finished), ...parseRecipients(rest)]).toEqual(
        parseRecipients(text),
      );
    });
  });
});
