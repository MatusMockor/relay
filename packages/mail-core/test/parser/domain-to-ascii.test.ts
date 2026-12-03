import { domainToASCII } from 'node:url';
import { describe, expect, it } from 'vitest';
import { domainToAscii } from '../../src/parser/domain-to-ascii';
import { whatwgDomainToAscii } from '../../src/parser/whatwg-domain-to-ascii';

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
  '\u{1E5D0}.com',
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

const bidiRuleViolations = ['ࡰx.com', '٠.com', '123.ישראל'];

const parityInputs = [...commonDomains, ...hostParserEdgeCases, ...forbiddenCodePoints];

describe('domainToAscii', () => {
  it.each(parityInputs)('matches node:url domainToASCII for %j', (input) => {
    expect(domainToAscii(input)).toBe(domainToASCII(input));
  });

  it.each(bidiRuleViolations)('matches node:url for the Bidi rule violation %j', (input) => {
    expect(domainToAscii(input)).toBe(domainToASCII(input));
  });
});

describe('whatwgDomainToAscii', () => {
  it.each(parityInputs)('matches node:url domainToASCII for %j', (input) => {
    expect(whatwgDomainToAscii(input)).toBe(domainToASCII(input));
  });

  it.each(bidiRuleViolations)(
    'rejects %j under the URL Standard CheckBidi rule that node:url skips',
    (input) => {
      expect(whatwgDomainToAscii(input)).toBe('');
    },
  );
});
