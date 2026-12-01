import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppProviders } from '../src/composition/AppProviders';
import { MobileShell } from '../src/shell/MobileShell';
import { useModalSurface } from '../src/shell/modal-surfaces';
import { currentControl, pressedControlProps } from '../src/shell/pressed-control';
import { Sheet } from '../src/shell/Sheet';
import { testDependencies, testQueryClient } from './support/render-mobile';

function Harness() {
  const [open, setOpen] = useState(false);
  const [nested, setNested] = useState(false);
  const [opener, setOpener] = useState<'ready' | 'disabled' | 'removed'>('ready');
  const surface = useModalSurface();
  const show = () => {
    setOpen(true);
  };
  return (
    <div {...pressedControlProps}>
      <div ref={surface} role="region" tabIndex={0} aria-label="Pozadie">
        {opener === 'removed' ? null : (
          <button type="button" disabled={opener === 'disabled'} onClick={show}>
            A
          </button>
        )}
        <button type="button" onKeyDown={show}>
          B
        </button>
        <button type="button">Iné</button>
        {open ? (
          <Sheet
            title="Účty"
            onClose={() => {
              setOpen(false);
            }}
          >
            <button
              type="button"
              onClick={() => {
                setOpener('removed');
              }}
            >
              Odstrániť
            </button>
            <button
              type="button"
              onClick={() => {
                setOpener('disabled');
              }}
            >
              Vypnúť
            </button>
            <button
              type="button"
              onClick={() => {
                setNested(true);
              }}
            >
              Práca
            </button>
            {nested ? (
              <Sheet
                title="Potvrdenie"
                onClose={() => {
                  setNested(false);
                }}
              >
                Text
              </Sheet>
            ) : null}
          </Sheet>
        ) : null}
      </div>
    </div>
  );
}

const button = (name: string): HTMLElement => screen.getByRole('button', { name });

const tap = (control: HTMLElement): void => {
  fireEvent.pointerDown(control);
  fireEvent.click(control);
};

const isInert = (element: Element): boolean => element.closest('[inert]') !== null;

const closedWithFocusOn = (name: string): void => {
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(button(name));
};

describe('sheet', () => {
  beforeEach(() => {
    render(<Harness />);
    tap(button('A'));
  });

  it('is a named modal dialog that takes focus', () => {
    const dialog = screen.getByRole('dialog', { name: 'Účty' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('closes with its button and returns focus to a control that was only tapped', () => {
    tap(button('Zavrieť'));
    closedWithFocusOn('A');
  });

  it('closes with the backdrop', () => {
    const backdrop = screen.getByRole('dialog').parentElement;
    expect(backdrop).not.toBeNull();
    fireEvent.mouseDown(backdrop ?? document.body);
    closedWithFocusOn('A');
  });

  it('closes with Escape', () => {
    fireEvent.keyDown(document.body, { key: 'Escape' });
    closedWithFocusOn('A');
  });

  it('keeps focus inside', () => {
    const close = button('Zavrieť');
    const last = button('Práca');
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('returns to the focused control that opened it, not to an earlier tapped one', () => {
    tap(button('Zavrieť'));
    tap(button('Iné'));
    button('B').focus();
    fireEvent.keyDown(button('B'), { key: 'Enter' });
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    closedWithFocusOn('B');
  });

  it('returns to the tapped control that opened it, not to an earlier focused one', () => {
    tap(button('Zavrieť'));
    button('B').focus();
    tap(button('A'));
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    closedWithFocusOn('A');
  });

  it.each(['Odstrániť', 'Vypnúť'])(
    'leaves focus to the shared trap when the opener is gone or disabled: %s',
    (change) => {
      tap(button('Zavrieť'));
      button('B').focus();
      tap(button('A'));
      tap(button(change));
      fireEvent.keyDown(document.body, { key: 'Escape' });
      closedWithFocusOn('B');
    },
  );

  it('uses the control from the latest interaction', () => {
    tap(button('Zavrieť'));
    tap(button('Iné'));
    button('B').focus();
    expect(currentControl()).toBe(button('B'));
    fireEvent.pointerDown(button('Iné'));
    expect(currentControl()).toBe(button('Iné'));
    fireEvent.keyDown(button('B'), { key: 'Shift' });
    expect(currentControl()).toBe(button('B'));
    fireEvent.pointerDown(button('Iné'));
    button('A').focus();
    fireEvent.click(button('Iné'));
    expect(currentControl()).toBe(button('Iné'));
  });

  it('returns to the tapped control when the tap focused only its panel', () => {
    tap(button('Zavrieť'));
    screen.getByRole('region', { name: 'Pozadie' }).focus();
    tap(button('A'));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    closedWithFocusOn('A');
  });

  it('restores the background before it returns focus', () => {
    const background = screen.getByRole('region', { name: 'Pozadie' });
    const inertOnFocus: boolean[] = [];
    button('A').addEventListener('focus', () => {
      inertOnFocus.push(isInert(background));
    });
    expect(isInert(background)).toBe(true);
    tap(button('Zavrieť'));
    expect(inertOnFocus).toEqual([false]);
  });

  it('keeps everything below a second sheet inert', () => {
    const first = screen.getByRole('dialog', { name: 'Účty' });
    tap(button('Práca'));
    const second = screen.getByRole('dialog', { name: 'Potvrdenie' });
    expect([isInert(first), isInert(second)]).toEqual([true, false]);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(isInert(first)).toBe(false);
    expect(isInert(screen.getByRole('region', { name: 'Pozadie' }))).toBe(true);
    expect(document.activeElement).toBe(button('Práca'));
  });
});

describe('sheet over the mobile shell', () => {
  it('makes the app inert except for the sheet and the toast region', () => {
    const content = (open: boolean) => (
      <>
        <MobileShell />
        {open ? (
          <Sheet title="Účty" onClose={() => undefined}>
            Text
          </Sheet>
        ) : null}
      </>
    );
    const dependencies = testDependencies();
    const queryClient = testQueryClient();
    const app = (open: boolean) => (
      <AppProviders dependencies={dependencies} queryClient={queryClient}>
        {content(open)}
      </AppProviders>
    );
    const { container, rerender } = render(app(false));
    const background = [
      screen.getByText('Ukážkové dáta'),
      screen.getByRole('tabpanel', { name: 'Pošta' }),
      screen.getByRole('tablist'),
    ];
    const toasts = container.querySelector('[aria-live="polite"]');
    expect(toasts).not.toBeNull();
    expect(background.map(isInert)).toEqual([false, false, false]);
    rerender(app(true));
    expect(background.map(isInert)).toEqual([true, true, true]);
    expect(isInert(screen.getByRole('dialog', { name: 'Účty' }))).toBe(false);
    expect(toasts?.closest('[inert]')).toBeNull();
    rerender(app(false));
    expect(background.map(isInert)).toEqual([false, false, false]);
  });
});
