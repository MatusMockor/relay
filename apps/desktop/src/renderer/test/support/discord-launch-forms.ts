import { fireEvent, screen, within } from '@testing-library/react';

export const TOKEN = 'fake.discord-token_value';

export const fill = (label: string, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

export const press = (name: string, scope: HTMLElement = document.body): void => {
  fireEvent.click(within(scope).getByRole('button', { name }));
};

export const verifyToken = async (): Promise<HTMLElement> => {
  await screen.findByRole('form', { name: 'Token Discord bota' });
  fill('Token bota', TOKEN);
  press('Overiť');
  return screen.findByRole('region', { name: 'Aplikácia Môj most' });
};
