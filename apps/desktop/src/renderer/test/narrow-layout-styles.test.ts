import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const styles = (name: string): string =>
  readFileSync(`src/renderer/src/styles/${name}.css`, 'utf8').replace(/\s+/g, ' ');

const ruleOf = (name: string, selector: string): string =>
  styles(name)
    .split('}')
    .find((rule) => rule.trim().startsWith(`${selector} {`)) ?? '';

describe('styles of narrow and low windows', () => {
  it('never hides the trash of an open mail', () => {
    const hiding = styles('thread-actions')
      .split('}')
      .filter((rule) => rule.includes('display: none'));
    expect(hiding.length).toBeGreaterThan(0);
    hiding.forEach((rule) => {
      expect(rule).not.toMatch(/> (:is\([^)]*)?\[data-action='trash'\]/);
      expect(rule).toContain(":has([data-action='trash'])");
    });
  });

  it.each([
    ['launcher', '.lch'],
    ['sheets', '.sheet'],
    ['rule-from-mail', '.rfm'],
    ['compose-size', '.nm'],
    ['palette', '.keys'],
  ])('leaves room for a notice under the dialog in %s', (name, selector) => {
    expect(ruleOf(name, selector)).toContain('var(--sheet-room)');
  });

  it('shortens the title of found work and never its code', () => {
    expect(ruleOf('search-sources', '.spal-run .spal-code')).toContain('flex: none');
    expect(ruleOf('search-sources', '.spal-run .s, .spal-run .n')).toContain(
      'text-overflow: ellipsis',
    );
  });
});
