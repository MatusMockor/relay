import { act, fireEvent, screen, within } from '@testing-library/react';

export const sidebar = () => screen.getByRole('navigation', { name: 'Priečinky' });

export const group = (name: string) => within(sidebar()).getByRole('region', { name });

export const menuLabels = () =>
  within(screen.getByRole('menu'))
    .getAllByRole('menuitem')
    .map((entry) => entry.textContent);

export const rightClick = (element: HTMLElement): boolean => {
  let notPrevented = true;
  act(() => {
    notPrevented = fireEvent.contextMenu(element, { clientX: 40, clientY: 200 });
  });
  return notPrevented;
};

export const choose = async (label: string) => {
  await act(async () => {
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: label }));
    await Promise.resolve();
  });
};
