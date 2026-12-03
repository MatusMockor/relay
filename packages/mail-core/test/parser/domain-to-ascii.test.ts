import { domainToASCII } from 'node:url';
import { describe, expect, it } from 'vitest';
import { domainToAscii } from '../../src/parser/domain-to-ascii';

const inputs = [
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
  'ex|ample.com',
  'ex<ample>.com',
  'ex\u0001ample.com',
  'ex\u007fample.com',
];

describe('domainToAscii', () => {
  it.each(inputs)('matches node:url domainToASCII for %j', (input) => {
    expect(domainToAscii(input)).toBe(domainToASCII(input));
  });
});
