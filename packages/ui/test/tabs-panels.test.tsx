import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Tabs } from '../src';

afterEach(() => {
  cleanup();
});

const ITEMS = [
  { key: 'contact', label: 'Kontakt' },
  { key: 'ai', label: 'AI', hint: 'Asistent' },
] as const;

describe('Tabs panel links', () => {
  it('renders the same markup without panel ids', () => {
    const { container } = render(
      <Tabs label="Panel" items={ITEMS} active="contact" onSelect={() => undefined} />,
    );
    expect(container.innerHTML).toBe(
      '<div role="tablist" aria-label="Panel">' +
        '<button type="button" role="tab" aria-selected="true" tabindex="0" class="stab on">Kontakt</button>' +
        '<button type="button" role="tab" aria-selected="false" tabindex="-1" title="Asistent" class="stab">AI</button>' +
        '</div>',
    );
  });

  it('links every tab to its panel', () => {
    render(
      <Tabs
        label="Panel"
        items={ITEMS}
        active="contact"
        onSelect={() => undefined}
        idsOf={(key) => ({ tab: `tab-${key}`, panel: `panel-${key}` })}
      />,
    );
    const tab = screen.getByRole('tab', { name: 'AI' });
    expect(tab.id).toBe('tab-ai');
    expect(tab.getAttribute('aria-controls')).toBe('panel-ai');
  });
});
