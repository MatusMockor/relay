import { act, screen } from '@testing-library/react';
import { menuCommandAction } from '../../src/features/updates/menu-command-actions';

export const requestComposer = (): void => {
  act(menuCommandAction({ command: 'compose' }));
};

export const openComposer = (): HTMLElement => {
  requestComposer();
  return screen.getByRole('dialog', { name: 'Nová správa' });
};
