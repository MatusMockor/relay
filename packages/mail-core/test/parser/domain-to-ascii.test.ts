import { domainToASCII } from 'node:url';
import { describe, expect, it } from 'vitest';
import { domainToAscii } from '../../src/parser/domain-to-ascii';
import { tr46DomainToAscii } from '../../src/parser/tr46-domain-to-ascii';

const commonDomains = [
  'example.com',
  'bücher.example',
  'BÜCHER.example',
  '例え.テスト',
  'xn--bcher-kva.example',
  'a..b',
  '',
  'ex ample.com',
  'faß.de',
  'straße.de',
  '-lead.example',
  'ab--c.example',
];

const hostParserEdgeCases = [
  'a\tb.com',
  'a\nb.com',
  'a%41.com',
  'ࡰx.com',
  '\u{1E5D0}.com',
  '٠.com',
  '1.2.3.4',
  '127.1',
  'a/b.com',
  'a?b.com',
  'a#b.com',
  'a@b.com',
  'a:b.com',
  'a\\b.com',
];

const forbiddenCodePoints = [
  'ex|ample.com',
  'ex<ample>.com',
  'ex\u0001ample.com',
  'ex\u007fample.com',
];

describe('domainToAscii', () => {
  it.each([...commonDomains, ...hostParserEdgeCases, ...forbiddenCodePoints])(
    'matches node:url domainToASCII for %j',
    (input) => {
      expect(domainToAscii(input)).toBe(domainToASCII(input));
    },
  );
});

describe('tr46DomainToAscii', () => {
  it.each([...commonDomains, ...forbiddenCodePoints])(
    'fallback matches node:url for common domains: %j',
    (input) => {
      expect(tr46DomainToAscii(input)).toBe(domainToASCII(input));
    },
  );
});
