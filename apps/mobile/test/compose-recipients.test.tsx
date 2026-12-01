import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  chips,
  editor,
  expectFocus,
  field,
  openNewMail,
  renderCompose,
  values,
  write,
} from './support/composer';

const INVALID = 'Neplatná adresa';

const press = (key: string, init: { readonly isComposing?: boolean } = {}): void => {
  fireEvent.keyDown(field('Komu'), { key, ...init });
};

const paste = (text: string): boolean =>
  fireEvent.paste(field('Komu'), { clipboardData: { getData: () => text } });

const removeButton = (name: string) => within(editor()).getByRole('button', { name });

describe('recipients', () => {
  beforeEach(async () => {
    await renderCompose();
    openNewMail();
  });

  it.each([
    ['a comma', () => undefined, 'jana@b.sk,'],
    ['a semicolon', () => undefined, 'jana@b.sk; '],
    [
      'Enter',
      () => {
        press('Enter');
      },
      'jana@b.sk',
    ],
    [
      'leaving the field',
      () => {
        fireEvent.blur(field('Komu'));
      },
      'jana@b.sk',
    ],
  ])('become chips after %s', (_name, finish, text) => {
    write('Komu', text);
    finish();
    expect(values()).toMatchObject({ chips: ['jana@b.sk'], recipientText: '' });
  });

  it('keeps names, also with a comma inside quotes', () => {
    write('Komu', 'Jana Nová <jana@b.sk>, "Kováč, Ján" <jan@b.sk>');
    expect(values().recipientText).toBe('"Kováč, Ján" <jan@b.sk>');
    write('Komu', `${field('Komu').value};`);
    expect(chips()).toEqual(['Jana Nová', 'Kováč, Ján']);
    expect(removeButton('Odstrániť príjemcu Kováč, Ján (jan@b.sk)')).toBeDefined();
  });

  it('accepts a pasted list around the text that is already there', () => {
    write('Komu', 'Jana ');
    expect(paste('<jana@b.sk>;peter@c.sk\r\nzle\nJANA@B.SK')).toBe(false);
    expect(values()).toMatchObject({
      chips: ['Jana', 'peter@c.sk', `zle${INVALID}`],
      recipientText: '',
    });
    expect(paste('ema@d.sk')).toBe(true);
    expect(chips()).toHaveLength(3);
  });

  it('pastes a list in place of the selected text', () => {
    write('Komu', 'xx peter@c.sk');
    const input = field('Komu');
    input.setSelectionRange(0, 3);
    paste('jana@b.sk, ');
    expect(chips()).toEqual(['jana@b.sk', 'peter@c.sk']);
  });

  it('merges duplicates without case', () => {
    write('Komu', 'Jana <jana@b.sk>,');
    write('Komu', 'JANA@b.sk,');
    expect(values()).toMatchObject({ chips: ['Jana'], recipientText: '' });
  });

  it('keeps invalid addresses and marks them with text', () => {
    write('Komu', 'zle, Jana <jana>, a@b.sk,');
    expect(chips()).toEqual([`zle${INVALID}`, `Jana <jana>${INVALID}`, 'a@b.sk']);
    fireEvent.click(removeButton('Odstrániť neplatnú adresu Jana <jana>'));
    expect(chips()).toEqual([`zle${INVALID}`, 'a@b.sk']);
  });

  it('removes the last chip with Backspace only in an empty field', () => {
    write('Komu', 'a@b.sk, c@d.sk, x');
    press('Backspace');
    expect(chips()).toEqual(['a@b.sk', 'c@d.sk']);
    write('Komu', '');
    press('Backspace');
    expect(chips()).toEqual(['a@b.sk']);
  });

  it('ignores Enter while the keyboard is composing a letter', () => {
    write('Komu', 'jana@b.sk');
    press('Enter', { isComposing: true });
    expect(values()).toMatchObject({ chips: [], recipientText: 'jana@b.sk' });
  });

  it('moves on from empty fields with Enter', async () => {
    press('Enter');
    await expectFocus(() => field('Predmet'));
    fireEvent.keyDown(field('Predmet'), { key: 'Enter' });
    await expectFocus(() => field('Text'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('returns a keyboard user to the field after removing a chip', async () => {
    write('Komu', 'a@b.sk, c@d.sk,');
    const remove = removeButton('Odstrániť príjemcu a@b.sk');
    remove.focus();
    fireEvent.keyDown(remove, { key: 'Enter' });
    fireEvent.click(remove);
    expect(chips()).toEqual(['c@d.sk']);
    await expectFocus(() => field('Komu'));
  });

  it('sets up every field for its content', () => {
    const attributes = (label: string) => {
      const control = field(label);
      return ['type', 'inputmode', 'autocapitalize', 'autocorrect', 'spellcheck', 'enterkeyhint']
        .map((name) => control.getAttribute(name))
        .join(' ');
    };
    expect(attributes('Komu')).toBe('text email none off false next');
    expect(attributes('Predmet')).toBe('text text sentences on true next');
    expect(field('Text').tagName).toBe('TEXTAREA');
    expect(attributes('Text')).toBe(' text sentences on true enter');
  });
});
