// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openRight, selectFolder } from '../src/features/mail/navigation';
import { AGENTS, NEXT } from '../src/state/folders';
import { demoClient } from './features-support';
import { renderApp, resetStores } from './support/render-app';

const WIDTH = window.innerWidth;
const POSITIONED: ReadonlySet<string> = new Set(['relative', 'absolute', 'fixed', 'sticky']);

const addStyles = (): HTMLStyleElement => {
  const style = document.createElement('style');
  style.textContent = ['empty', 'side', 'hub-shell']
    .map((name) => readFileSync(`src/renderer/src/styles/${name}.css`, 'utf8'))
    .join('\n');
  document.head.append(style);
  return style;
};

const positionedAncestor = (element: Element): Element | null => {
  const parent = element.parentElement;
  if (parent === null || POSITIONED.has(getComputedStyle(parent).position)) {
    return parent;
  }
  return positionedAncestor(parent);
};

describe('empty state in the right panel', () => {
  let style: HTMLStyleElement;

  beforeEach(() => {
    resetStores();
    style = addStyles();
  });
  afterEach(() => {
    style.remove();
    window.innerWidth = WIDTH;
    resetStores();
  });

  it.each([
    { folder: NEXT, name: 'Náhľad', width: 1440 },
    { folder: AGENTS, name: 'Detail úlohy', width: 1440 },
    { folder: NEXT, name: 'Náhľad', width: 728 },
    { folder: AGENTS, name: 'Detail úlohy', width: 728 },
  ])('stays inside the pane of $folder.kind at $width px', async ({ folder, name, width }) => {
    window.innerWidth = width;
    renderApp({ demo: demoClient });
    await screen.findByRole('listbox', { name: 'Konverzácie' });
    act(() => {
      selectFolder(folder);
      openRight('contact');
    });
    const pane = screen.getByRole('region', { name });
    const empty = document.createElement('div');
    empty.className = 'zero';
    (pane.querySelector('.nx-side-item') ?? pane).append(empty);
    expect(getComputedStyle(empty).position).toBe('absolute');
    expect(pane.contains(positionedAncestor(empty))).toBe(true);
  });
});
