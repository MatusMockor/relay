import { screen } from '@testing-library/react-native';

const endingWith = (label: string): RegExp => new RegExp(`, ${label}$`);

export const toastAction = (label: string) =>
  screen.getByRole('button', { name: endingWith(label) });

export const findToastAction = (label: string) =>
  screen.findByRole('button', { name: endingWith(label) });
