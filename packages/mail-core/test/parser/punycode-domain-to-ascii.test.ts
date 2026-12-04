import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { domainToASCII, fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createPunycodeDomainToAscii } from '../../src/parser/punycode-domain-to-ascii';
import {
  arabicNumberLeadingLabels,
  invalidALabels,
  bidiRuleViolations,
  forbiddenCodePoints,
  hostParserEdgeCases,
  uts46ParityCases,
} from '../support/domain-fixtures';

const SRC_DIR = fileURLToPath(new URL('../../src', import.meta.url));
const PACKAGE_JSON = fileURLToPath(new URL('../../package.json', import.meta.url));
const SPECIFIER = /\bfrom\s+['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g;

const domains = [
  'example.com',
  '127.1',
  'bücher.example',
  'BÜCHER.example',
  '例え.テスト',
  'xn--bcher-kva.example',
  'faß.de',
  'straße.de',
  'a..b',
  '',
  'ex ample.com',
  '-lead.example',
  'ab--c.example',
  '例え。テスト',
];

const domainsWithParity = [
  ...domains,
  ...hostParserEdgeCases,
  ...forbiddenCodePoints,
  ...bidiRuleViolations.filter((input) => !arabicNumberLeadingLabels.includes(input)),
  ...uts46ParityCases,
];

const KNOWN_DIFFERENCES: ReadonlyArray<{ input: string; expected: string; nodeUrl: string }> = [
  { input: '\u2488.com', expected: '1..com', nodeUrl: '' },
];

const punycodeDomainToAscii = createPunycodeDomainToAscii(URL);

const sourceFiles = (): string[] =>
  readdirSync(SRC_DIR, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts'))
    .map((file) => join(SRC_DIR, file));

const specifiersOf = (file: string): string[] =>
  [...readFileSync(file, 'utf8').matchAll(SPECIFIER)]
    .map((match) => match[1] ?? match[2])
    .filter((specifier): specifier is string => specifier !== undefined);

const isWhatwgUrl = (specifier: string): boolean =>
  specifier === 'whatwg-url' || specifier.startsWith('whatwg-url/');

describe('createPunycodeDomainToAscii', () => {
  it.each(domainsWithParity)(
    'matches node:url domainToASCII through the punycode path for %j',
    (input) => {
      expect(punycodeDomainToAscii(input)).toBe(domainToASCII(input));
    },
  );

  it.each(arabicNumberLeadingLabels)(
    'rejects a label that starts with an Arabic number like current node:url for %j',
    (input) => {
      expect(punycodeDomainToAscii(input)).toBe('');
    },
  );

  it.each(invalidALabels)('rejects the invalid A-label %j', (input) => {
    expect(punycodeDomainToAscii(input)).toBe('');
  });

  it.each(KNOWN_DIFFERENCES)(
    'differs from node:url UTS 46 mapping for $input',
    ({ input, expected, nodeUrl }) => {
      expect(domainToASCII(input)).toBe(nodeUrl);
      expect(punycodeDomainToAscii(input)).toBe(expected);
    },
  );

  it('does not load whatwg-url', () => {
    const manifest = JSON.parse(readFileSync(PACKAGE_JSON, 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };

    expect(sourceFiles().flatMap(specifiersOf).filter(isWhatwgUrl)).toEqual([]);
    expect(Object.keys(manifest.dependencies ?? {})).not.toContain('whatwg-url');
    expect(Object.keys(manifest.devDependencies ?? {})).not.toContain('@types/whatwg-url');
  });
});
