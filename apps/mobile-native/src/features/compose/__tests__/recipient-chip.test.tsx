import type { RecipientEntry } from '@relay/client';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { z } from 'zod';
import { RecipientChip } from '../RecipientChip';

const SizeSchema = z.object({ width: z.number(), height: z.number() });
const MinHeightSchema = z.object({ minHeight: z.number() });

const entryOf = (email: string, valid: boolean): RecipientEntry => ({
  address: { name: null, email },
  valid,
});

describe('RecipientChip', () => {
  it('gives the remove control a full 44 pt target inside a 44 pt chip', async () => {
    const removed: string[] = [];
    await render(
      <RecipientChip
        entry={entryOf('jana@firma.sk', true)}
        onRemove={() => removed.push('jana')}
      />,
    );
    const remove = screen.getByRole('button', { name: 'Odstrániť jana@firma.sk' });
    const { width, height } = SizeSchema.parse(StyleSheet.flatten(remove.props.style));
    const chip = MinHeightSchema.parse(
      StyleSheet.flatten(screen.getByTestId('recipient-chip').props.style),
    );

    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
    expect(chip.minHeight).toBeGreaterThanOrEqual(height);
    await fireEvent.press(remove);
    expect(removed).toEqual(['jana']);
  });

  it('tells a screen reader that an address is invalid', async () => {
    await render(<RecipientChip entry={entryOf('peter@', false)} onRemove={() => undefined} />);

    expect(screen.getByLabelText('peter@, neplatná adresa')).toBeTruthy();
  });

  it('keeps a valid address label as it is', async () => {
    await render(
      <RecipientChip entry={entryOf('jana@firma.sk', true)} onRemove={() => undefined} />,
    );

    expect(screen.queryByLabelText(/neplatná adresa/)).toBeNull();
    expect(screen.getByText('jana@firma.sk')).toBeTruthy();
  });
});
