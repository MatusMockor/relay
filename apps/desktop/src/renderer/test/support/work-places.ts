import { act, fireEvent, screen, within } from '@testing-library/react';
import { expect } from 'vitest';
import { conversation } from './open-work';

export const list = (): HTMLElement => {
  const found = conversation().querySelector<HTMLElement>('.cm-list');
  expect(found).not.toBeNull();
  return found ?? document.body;
};

export const scrollFeedTo = (top: number): void => {
  act(() => {
    const element = list();
    fireEvent.wheel(element);
    element.scrollTop = top;
    fireEvent.scroll(element);
  });
};

export const missingToEnd = (): number =>
  list().scrollHeight - list().scrollTop - list().clientHeight;

export const lineInView = (): string | undefined => {
  const { scrollTop } = list();
  const slots = [...list().querySelectorAll<HTMLElement>('.cm-slot')].map((slot) => ({
    key: slot.querySelector<HTMLElement>('[data-message]')?.dataset.message,
    offset: scrollTop - Number.parseFloat(slot.style.top),
  }));
  const shown = slots
    .filter(({ key, offset }) => key !== undefined && offset >= 0)
    .sort((left, right) => left.offset - right.offset)[0];
  return shown === undefined ? undefined : `${shown.key ?? ''}+${String(shown.offset)}`;
};

export const sidePanel = () => within(screen.getByRole('complementary', { name: 'Pravý panel' }));

export const block = (name: string) => within(sidePanel().getByRole('region', { name }));

export const frames = (): Promise<void> =>
  act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 200);
    });
  });
