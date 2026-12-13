import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { z } from 'zod';

type Element = ReturnType<typeof screen.getByText>;

const EndReachedSchema = z.object({
  onEndReached: z.custom<() => void>((value) => typeof value === 'function'),
});

const RefreshableSchema = z.object({
  refreshControl: z.object({
    props: z.object({ onRefresh: z.custom<() => void>((value) => typeof value === 'function') }),
  }),
});

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const LIST_LOAD = { timeout: 10_000, interval: 50 } as const;

export const rowLabelOf = (row: Element): string => z.string().parse(row.props.accessibilityLabel);

const rowsFor = (subject: string): Element[] =>
  screen
    .queryAllByRole('button', { name: new RegExp(escaped(subject)) })
    .filter((row) => row.props.testID === 'thread-row');

export const queryRowFor = (subject: string): Element | null => rowsFor(subject)[0] ?? null;

export const rowFor = (subject: string): Element => {
  const rows = rowsFor(subject);
  expect(rows).toHaveLength(1);
  return rows[0] ?? screen.getByTestId('thread-row');
};

export const findRowFor = (
  subject: string,
  wait?: { readonly timeout: number; readonly interval: number },
): Promise<Element> => waitFor(() => rowFor(subject), wait);

export const reachListEnd = (): void => {
  EndReachedSchema.parse(screen.getByTestId('thread-list').props).onEndReached();
};

export const pullToRefresh = async (): Promise<void> => {
  const { refreshControl } = RefreshableSchema.parse(screen.getByTestId('thread-list').props);
  await act(() => {
    refreshControl.props.onRefresh();
  });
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
