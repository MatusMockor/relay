import { fireEvent, screen } from '@testing-library/react-native';
import { z } from 'zod';

type Element = ReturnType<typeof screen.getByText>;

const EndReachedSchema = z.object({
  onEndReached: z.custom<() => void>((value) => typeof value === 'function'),
});

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const rowFor = (subject: string): Element =>
  screen.getByRole('button', { name: new RegExp(escaped(subject)) });

export const findRowFor = (
  subject: string,
  wait?: { readonly timeout: number; readonly interval: number },
): Promise<Element> => screen.findByRole('button', { name: new RegExp(escaped(subject)) }, wait);

export const rowLabelOf = (row: Element): string => z.string().parse(row.props.accessibilityLabel);

export const reachListEnd = (): void => {
  EndReachedSchema.parse(screen.getByTestId('thread-list').props).onEndReached();
};

export const chooseFolder = async (current: string, next: string): Promise<void> => {
  await fireEvent.press(screen.getByRole('button', { name: `Priečinok: ${current}` }));
  await fireEvent.press(await screen.findByRole('button', { name: next }));
  await screen.findByRole('button', { name: `Priečinok: ${next}` });
};

export const chooseAccount = async (current: string, next: string): Promise<void> => {
  await fireEvent.press(screen.getByRole('button', { name: `Účet: ${current}` }));
  await fireEvent.press(await screen.findByRole('button', { name: next }));
  await screen.findByRole('button', { name: `Účet: ${next}` });
};
