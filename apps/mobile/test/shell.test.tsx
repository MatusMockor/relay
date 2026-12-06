import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { useDependencies } from '../src/composition/dependencies-context';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { toastStore } from '../src/state/toast-store';
import { MemoryPlatform } from './support/memory-platform';
import { renderMobile, testDependencies } from './support/render-mobile';

const TABS = ['Pošta', 'Úlohy', 'Hľadať'];
const HEADINGS = ['Doručená pošta', 'Moje úlohy', 'Hľadať'];

describe('mobile shell', () => {
  it('shows three tabs and the demo label', () => {
    renderMobile();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(TABS);
    TABS.forEach((name, index) => {
      fireEvent.click(screen.getByRole('tab', { name }));
      expect(screen.getByRole('tab', { name, selected: true })).toBeDefined();
      expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
        HEADINGS[index],
      ]);
      expect(getComputedStyle(screen.getByText('Ukážkové dáta')).visibility).toBe('visible');
    });
    expect(screen.queryByText('Kalendár')).toBeNull();
  });

  it('keeps inactive tabs mounted and inert', () => {
    renderMobile();
    const panels = screen.getAllByRole('tabpanel', { hidden: true });
    fireEvent.click(screen.getByRole('tab', { name: 'Úlohy' }));
    expect(screen.getAllByRole('tabpanel', { hidden: true })).toEqual(panels);
    expect(panels.map((panel) => panel.hasAttribute('inert'))).toEqual([true, false, true]);
    expect(screen.getAllByRole('tabpanel')).toEqual([panels[1]]);
  });

  it('links every tab to its panel and makes only the selected panel focusable', () => {
    renderMobile();
    fireEvent.click(screen.getByRole('tab', { name: 'Úlohy' }));
    const panels = screen.getAllByRole('tabpanel', { hidden: true });
    expect(panels.map((panel) => panel.tabIndex)).toEqual([-1, 0, -1]);
    screen.getAllByRole('tab').forEach((tab, index) => {
      expect(tab.id).not.toBe('');
      expect(panels[index]?.getAttribute('aria-labelledby')).toBe(tab.id);
      expect(tab.getAttribute('aria-controls')).toBe(panels[index]?.id);
    });
    expect(screen.getByRole('tabpanel', { name: 'Úlohy' })).toBe(panels[1]);
  });

  it('returns the platform that the app receives', () => {
    const platform = new MemoryPlatform();
    const listener = vi.fn();
    platform.onBackground(listener);
    const rendered = renderMobile({ platform });
    expect(rendered.platform).toBe(platform);
    rendered.platform.goToBackground();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('moves between tabs with the arrow keys', () => {
    renderMobile();
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Pošta' }), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Úlohy', selected: true }));
  });

  it('starts every render from fresh stores, data and cache', () => {
    const first = renderMobile();
    act(() => {
      useMobileUi.getState().selectTab('search');
      toastStore.show('Staré');
    });
    first.unmount();
    const second = renderMobile();
    expect(screen.getByRole('tab', { name: 'Pošta', selected: true })).toBeDefined();
    expect(screen.queryByText('Staré')).toBeNull();
    expect(second.client).not.toBe(first.client);
    expect(second.queryClient).not.toBe(first.queryClient);
  });

  it('uses the desktop query defaults and ignores the network state', () => {
    const { queryClient } = renderMobile();
    expect(queryClient.getDefaultOptions()).toEqual({
      queries: {
        staleTime: 15_000,
        retry: 1,
        refetchOnWindowFocus: false,
        networkMode: 'always',
      },
      mutations: { networkMode: 'always' },
    });
  });

  it('renders the app from its dependencies', () => {
    render(<App dependencies={testDependencies()} />);
    expect(screen.getByRole('heading', { name: 'Doručená pošta' })).toBeDefined();
  });

  it('reports dependencies used outside their provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const Orphan = () => <>{useDependencies().undoSendMs}</>;
    expect(() => render(<Orphan />)).toThrow('DependenciesProvider chýba');
  });
});
