import type { MailClient } from '@relay/client';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { setUi } from '../../src/state/ui-store';
import { renderApp } from './render-app';

export const openExceptions = async (client: MailClient) => {
  renderApp({ demo: () => client });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  act(() => {
    setUi({ overlay: { kind: 'settings', section: 'notifications', adding: false } });
  });
  return within(screen.getByRole('region', { name: 'Výnimky' }));
};

export const changeValue = (element: HTMLElement, value: string) => {
  act(() => {
    fireEvent.change(element, { target: { value } });
  });
};

export const toastText = () =>
  screen
    .getAllByRole('status')
    .map((element) => element.textContent)
    .join(' ');
