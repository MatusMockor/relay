// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { demoAiModels } from '@relay/client/demo';
import type { AiModelCatalogEntries } from '@relay/shared';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ModelChoice } from '../src/features/ai/model-choice/model-choice';
import { ModelPicker } from '../src/features/settings/automations/ModelPicker';

const CATALOG = demoAiModels('2026-12-29T08:00:00.000Z');
const choices: ModelChoice[] = [];

interface HarnessProps {
  readonly initial: ModelChoice;
  readonly settingsOption?: boolean;
  readonly catalog?: AiModelCatalogEntries;
}

function Harness({ initial, settingsOption = false, catalog = CATALOG }: HarnessProps) {
  const [value, setValue] = useState(initial);
  return (
    <ModelPicker
      catalog={catalog}
      value={value}
      settingsOption={settingsOption}
      onChange={(next) => {
        choices.push(next);
        setValue(next);
      }}
    />
  );
}

const trigger = () => screen.getByRole('button', { name: /^Model AI:/ });

const open = () => {
  act(() => {
    fireEvent.click(trigger());
  });
  return screen.getByRole('dialog', { name: 'Model AI' });
};

const group = (menu: HTMLElement, name: string) => within(menu).getByRole('radiogroup', { name });

const pick = (menu: HTMLElement, name: string, option: string) => {
  act(() => {
    fireEvent.click(
      within(group(menu, name)).getByRole('radio', { name: new RegExp(`^${option}`) }),
    );
  });
};

const optionsOf = (menu: HTMLElement, name: string): (string | null)[] =>
  within(group(menu, name))
    .getAllByRole('radio')
    .map((item) => item.textContent);

describe('ModelPicker', () => {
  afterEach(() => {
    cleanup();
    choices.length = 0;
  });

  it('shows only the models of the chosen provider and the efforts of the chosen model', () => {
    render(<Harness initial={{ runner: 'claude', model: null, effort: null }} />);
    expect(trigger().getAttribute('aria-label')).toBe(
      'Model AI: Claude Code, Automaticky, Predvolené',
    );

    const menu = open();
    expect(optionsOf(menu, 'Model')).toEqual([
      'Automaticky✓',
      'Opus 5.5',
      'Sonnet 5.5',
      'Haiku 5.5',
    ]);
    expect(optionsOf(menu, 'Reasoning')).toContain('Max');
    pick(menu, 'Poskytovateľ', 'Codex');

    expect(optionsOf(menu, 'Model')).toEqual([
      'Automaticky✓',
      'GPT-6.1 Sol',
      'GPT-6 Astra',
      'GPT-6 Luna',
    ]);
    expect(optionsOf(menu, 'Reasoning')).toEqual(['Nízky', 'Stredný', 'Vysoký', 'Veľmi vysoký']);
    pick(menu, 'Model', 'GPT-6 Astra');
    pick(menu, 'Reasoning', 'Vysoký');

    expect(choices).toEqual([
      { runner: 'codex', model: null, effort: null },
      { runner: 'codex', model: 'gpt-6-astra', effort: null },
      { runner: 'codex', model: 'gpt-6-astra', effort: 'high' },
    ]);
    expect(trigger().textContent).toBe('GPT-6 Astra· Vysoký');
  });

  it('keeps a supported effort and drops an unsupported one when the provider changes', () => {
    render(<Harness initial={{ runner: 'claude', model: 'claude-haiku-5-5', effort: 'max' }} />);

    pick(open(), 'Poskytovateľ', 'Codex');

    expect(choices).toEqual([{ runner: 'codex', model: null, effort: null }]);
  });

  it('closes on Escape', () => {
    render(<Harness initial={{ runner: 'codex', model: null, effort: null }} />);
    open();

    act(() => {
      fireEvent.keyDown(document.body, { key: 'Escape' });
    });

    expect(screen.queryByRole('dialog', { name: 'Model AI' })).toBeNull();
  });

  it('offers following the settings only when asked and shows it on the trigger', () => {
    render(<Harness initial={{ runner: 'claude', model: null, effort: null }} settingsOption />);
    expect(trigger().getAttribute('aria-label')).toBe('Model AI: Podľa nastavení');
    expect(trigger().textContent).toBe('Podľa nastavení');

    const menu = open();
    expect(optionsOf(menu, 'Model')).toEqual([
      'Podľa nastavení✓',
      'Opus 5.5',
      'Sonnet 5.5',
      'Haiku 5.5',
    ]);
    expect(within(menu).queryByRole('radiogroup', { name: 'Reasoning' })).toBeNull();
    pick(menu, 'Poskytovateľ', 'Claude Code');
    pick(menu, 'Model', 'Podľa nastavení');

    expect(choices).toEqual([
      { runner: 'claude', model: 'opus', effort: null },
      { runner: 'claude', model: null, effort: null },
    ]);
  });

  it('keeps the explicit CLI default without the settings option', () => {
    render(<Harness initial={{ runner: 'claude', model: null, effort: null }} />);

    expect(optionsOf(open(), 'Model')[0]).toBe('Automaticky✓');
  });

  it('recognises a stored dated model behind an alias', () => {
    render(<Harness initial={{ runner: 'claude', model: 'claude-haiku-5-5', effort: 'low' }} />);

    expect(trigger().textContent).toBe('Haiku 5.5· Nízky');
    expect(optionsOf(open(), 'Model')).toContain('Haiku 5.5✓');
    expect(choices).toEqual([]);
  });

  it('marks a model missing from the list neutrally and keeps it selected', () => {
    render(<Harness initial={{ runner: 'codex', model: 'gpt-old', effort: 'high' }} />);
    expect(trigger().textContent).toBe('gpt-old· nie je v zozname');
    expect(trigger().querySelector('.warn')).toBeNull();

    const menu = open();

    expect(optionsOf(menu, 'Model')).toEqual([
      'Automaticky',
      'gpt-oldnie je v zozname',
      'GPT-6.1 Sol',
      'GPT-6 Astra',
      'GPT-6 Luna',
    ]);
    expect(within(menu).getByRole('radio', { name: /^gpt-old/, checked: true })).toBeDefined();
    pick(menu, 'Model', 'gpt-old');
    expect(choices).toEqual([{ runner: 'codex', model: 'gpt-old', effort: 'high' }]);
  });

  it('keeps the saved choice usable while the list is not known', () => {
    render(<Harness initial={{ runner: 'claude', model: 'haiku', effort: 'low' }} catalog={[]} />);
    expect(trigger().textContent).toBe('haiku· Nízky');

    const menu = open();

    expect(optionsOf(menu, 'Model')).toEqual(['Automaticky']);
    expect(within(menu).getByText('Zoznam modelov nie je k dispozícii.')).toBeDefined();
  });
});
