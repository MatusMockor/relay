import { domainToASCII } from 'node:url';
import { describe, expect, it } from 'vitest';
import { domainToAscii, domainToAsciiKind } from '../../src/parser/domain-to-ascii';
import {
  bidiRuleViolations,
  forbiddenCodePoints,
  hostParserEdgeCases,
  uts46ParityCases,
} from '../support/domain-fixtures';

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

const parityInputs = [
  ...commonDomains,
  ...hostParserEdgeCases,
  ...forbiddenCodePoints,
  ...uts46ParityCases,
];

describe('domainToAscii', () => {
  it('uses the native URL path on Node so desktop output stays byte-identical', () => {
    expect(domainToAsciiKind).toBe('url');
  });

  it.each(parityInputs)('matches node:url domainToASCII for %j', (input) => {
    expect(domainToAscii(input)).toBe(domainToASCII(input));
  });

  it.each(bidiRuleViolations)('matches node:url for the Bidi rule violation %j', (input) => {
    expect(domainToAscii(input)).toBe(domainToASCII(input));
  });
});
