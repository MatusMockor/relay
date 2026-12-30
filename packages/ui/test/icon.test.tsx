import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FolderIcon, Icon } from '../src';

afterEach(() => {
  cleanup();
});

describe('Icon', () => {
  it('keeps its shapes when a press renders the button again', () => {
    const { container, rerender } = render(<Icon name="reply" />);
    const pressed = container.querySelector('path');
    rerender(<Icon name="reply" />);
    expect(pressed).not.toBeNull();
    expect(container.querySelector('path')).toBe(pressed);
  });

  it('keeps the shapes of a folder icon too', () => {
    const { container, rerender } = render(<FolderIcon name="inbox" />);
    const pressed = container.querySelector('svg')?.firstElementChild ?? null;
    rerender(<FolderIcon name="inbox" />);
    expect(pressed).not.toBeNull();
    expect(container.querySelector('svg')?.firstElementChild).toBe(pressed);
  });

  it('draws the new shapes when the name changes', () => {
    const { container, rerender } = render(<Icon name="reply" />);
    const before = container.innerHTML;
    rerender(<Icon name="check" />);
    expect(container.innerHTML).not.toBe(before);
  });
});
