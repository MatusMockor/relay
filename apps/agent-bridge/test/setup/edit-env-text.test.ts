import { parseEnv } from 'node:util';
import { describe, expect, it } from 'vitest';
import { ConfigurationError } from '../../src/config/configuration-error';
import { editEnvText } from '../../src/setup/edit-env-text';

describe('editEnvText', () => {
  it('replaces, removes and adds values and keeps the other lines', () => {
    const content = '# note\nA=1\n\nexport B="2"\r\nA=3\nC=4\n';
    const edits = new Map([
      ['A', '9'],
      ['C', null],
      ['D', '5'],
    ]);
    expect(editEnvText(content, edits)).toBe('# note\nA=9\n\nexport B="2"\nD=5\n');
  });

  it.each(['/cesta s medzerou/dáta', '/a#b', "/it's", '/a"b', '/a$b'])(
    'writes %j so that it reads back the same',
    (value) => {
      expect(parseEnv(editEnvText('', new Map([['A', value]])))['A']).toBe(value);
    },
  );

  it.each([
    ['', '\'"`#'],
    ['X="a\nA=1\n"\n', '2'],
  ])('refuses to write %j when the result would read differently', (content, value) => {
    expect(() => editEnvText(content, new Map([['A', value]]))).toThrow(ConfigurationError);
  });
});
