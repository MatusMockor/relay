// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CustomEmoji } from '../src/features/emoji/custom-emoji';
import { completeEmoji } from '../src/features/emoji/emoji-completion';
import { EmojiCompletionList } from '../src/features/emoji/EmojiCompletionList';
import { EmojiGlyph } from '../src/features/emoji/EmojiGlyph';
import { EmojiPicker } from '../src/features/emoji/EmojiPicker';
import { rememberEmoji } from '../src/features/emoji/recent-emoji';

const PARTY = 'https://emoji.example.com/party.png';
const CUSTOM: readonly CustomEmoji[] = [
  { name: 'party', url: PARTY },
  { name: 'oslava', url: 'alias:party' },
  { name: 'pokazene', url: 'alias:neexistuje' },
];
const ANCHOR = { left: 100, right: 130, top: 100, bottom: 120 };

const picked: string[] = [];

function Harness({ customEmoji }: { readonly customEmoji: readonly CustomEmoji[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Pridať reakciu
      </button>
      {open ? (
        <EmojiPicker
          anchor={ANCHOR}
          customEmoji={customEmoji}
          onPick={(name) => {
            picked.push(name);
          }}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

const opener = () => screen.getByRole('button', { name: 'Pridať reakciu' });

const open = (customEmoji: readonly CustomEmoji[] = []): void => {
  render(<Harness customEmoji={customEmoji} />);
  opener().focus();
  fireEvent.click(opener());
};

const input = () => screen.getByRole<HTMLInputElement>('combobox', { name: 'Hľadať emoji' });
const cell = (name: string) => screen.getByRole('gridcell', { name });
const cellNames = () => screen.getAllByRole('gridcell').map((item) => item.ariaLabel);
const headings = () => screen.getAllByRole('rowheader').map((item) => item.textContent);

const press = (...keys: readonly string[]): void => {
  keys.forEach((key) => {
    fireEvent.keyDown(document.activeElement ?? document.body, { key });
  });
};

const type = (value: string): void => {
  fireEvent.change(input(), { target: { value } });
};

const activeName = (): string | null | undefined => {
  const id = input().getAttribute('aria-activedescendant');
  return id === null ? null : document.getElementById(id)?.ariaLabel;
};

beforeEach(() => {
  window.localStorage.clear();
  picked.length = 0;
});

afterEach(() => {
  cleanup();
});

describe('EmojiPicker', () => {
  it('opens on the search field and renders only the visible part of the grid', () => {
    open();
    expect(document.activeElement).toBe(input());
    expect(headings()[0]).toBe('Smajlíky a emócie');
    expect(activeName()).toBe('grinning');
    expect(screen.getAllByRole('gridcell').length).toBeLessThan(200);
  });

  it('picks with the mouse, closes and remembers the emoji', () => {
    open();
    fireEvent.click(cell('smile'));
    expect(picked).toEqual(['smile']);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(opener());
    expect(headings()[0]).toBe('Naposledy použité');
    expect(cellNames()[0]).toBe('smile');
  });

  it('searches by name and picks the first result with Enter', () => {
    open();
    type('rocket');
    expect(headings()).toEqual(['Výsledky hľadania']);
    press('Enter');
    expect(picked).toEqual(['rocket']);
  });

  it('says when nothing was found and ignores Enter', () => {
    open();
    type('qqqqq');
    expect(screen.getByRole('status').textContent).toBe('Nič sa nenašlo');
    press('Enter');
    expect(picked).toEqual([]);
    expect(screen.queryByRole('dialog')).not.toBeNull();
  });

  it('moves through the grid with the keyboard', () => {
    open();
    const names = cellNames();
    press('ArrowRight', 'ArrowRight');
    expect(activeName()).toBe(names[2]);
    press('ArrowDown');
    expect(activeName()).toBe(names[11]);
    press('Home');
    expect(activeName()).toBe(names[9]);
    press('End');
    expect(activeName()).toBe(names[17]);
    press('ArrowUp', 'ArrowLeft');
    expect(activeName()).toBe(names[7]);
    press('Enter');
    expect(picked).toEqual([names[7]]);
  });

  it('keeps the active emoji rendered while paging down and back', () => {
    open();
    press('PageDown', 'PageDown', 'PageDown', 'PageDown');
    expect(activeName()).toEqual(expect.any(String));
    expect(activeName()).not.toBe('grinning');
    press('PageUp', 'PageUp', 'PageUp', 'PageUp', 'PageUp');
    expect(activeName()).toBe('grinning');
  });

  it('jumps to a category, also from a search', () => {
    open();
    type('rocket');
    fireEvent.click(screen.getByRole('button', { name: 'Vlajky' }));
    expect(input().value).toBe('');
    expect(headings()).toContain('Vlajky');
    expect(activeName()).toBe('checkered_flag');
    expect(screen.getByRole('button', { name: 'Vlajky' }).ariaPressed).toBe('true');
  });

  it('uses the chosen skin tone and keeps it for the next time', () => {
    open();
    fireEvent.click(screen.getByRole('radio', { name: 'Stredný' }));
    type('wave');
    expect(cell('wave::skin-tone-4').textContent).toBe('👋🏽');
    fireEvent.click(cell('wave::skin-tone-4'));
    fireEvent.click(opener());
    expect(cellNames()[0]).toBe('wave::skin-tone-4');
    type('tada');
    press('Enter');
    expect(picked).toEqual(['wave::skin-tone-4', 'tada']);
  });

  it('reaches categories and skin tones with Tab and arrows', () => {
    open();
    press('Tab');
    expect(document.activeElement?.ariaLabel).toBe('Smajlíky a emócie');
    press('ArrowRight');
    expect(document.activeElement?.ariaLabel).toBe('Ľudia a gestá');
    expect(headings()).toContain('Ľudia a gestá');
    press('Tab');
    expect(document.activeElement?.ariaLabel).toBe('Bez odtieňa');
    press('ArrowRight');
    expect(screen.getByRole('radio', { name: 'Svetlý' }).ariaChecked).toBe('true');
    press('Tab');
    expect(document.activeElement).toBe(input());
  });

  it('closes with Escape and returns the focus', () => {
    open();
    press('Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener());
    expect(picked).toEqual([]);
  });

  it('offers the custom emoji of the workspace and skips broken ones', () => {
    rememberEmoji('party');
    rememberEmoji('inde_nahrate');
    open(CUSTOM);
    expect(headings().slice(0, 2)).toEqual(['Naposledy použité', 'Vlastné emoji']);
    expect(cellNames().slice(0, 3)).toEqual(['party', 'party', 'oslava']);
    const [, , alias] = screen.getAllByRole('gridcell');
    expect(alias?.querySelector('img')?.getAttribute('src')).toBe(PARTY);
  });
});

describe('EmojiGlyph', () => {
  it('renders a character, an image or the raw name', () => {
    const { container } = render(
      <p>
        <EmojiGlyph name="tada" customEmoji={CUSTOM} />
        <EmojiGlyph name="party" customEmoji={CUSTOM} />
        <EmojiGlyph name="neexistuje" customEmoji={CUSTOM} />
      </p>,
    );
    expect(container.textContent).toBe('🎉:neexistuje:');
    expect(screen.getByRole('img', { name: ':party:' }).getAttribute('src')).toBe(PARTY);
  });
});

describe('EmojiCompletionList', () => {
  it('shows the offers and reports the hovered and the picked one', () => {
    const completion = completeEmoji(':tad', 4, CUSTOM);
    const seen: (string | number)[] = [];
    render(
      <EmojiCompletionList
        id="navrhy"
        completion={completion ?? { start: 0, end: 0, query: '', options: [] }}
        active={0}
        tone={null}
        customEmoji={CUSTOM}
        onActive={(index) => {
          seen.push(index);
        }}
        onPick={(option) => {
          seen.push(option.name);
        }}
      />,
    );
    const list = screen.getByRole('listbox', { name: 'Návrhy emoji' });
    const [first] = within(list).getAllByRole('option');
    expect(first?.ariaSelected).toBe('true');
    expect(first?.textContent).toBe('🎉:tada:');
    act(() => {
      first?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
      first?.click();
    });
    expect(seen).toEqual([0, 'tada']);
  });
});
