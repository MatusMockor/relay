import { screen, within } from '@testing-library/react-native';
import type { TestInstance } from 'test-renderer';
import { z } from 'zod';

const TabSchema = z.object({
  accessibilityLabel: z.string(),
  role: z.string(),
  accessibilityState: z.object({ selected: z.boolean() }),
});

export interface ShownTab {
  readonly label: string;
  readonly role: string;
  readonly selected: boolean;
}

export const tabBars = (): TestInstance[] =>
  screen.container.queryAll(({ props }) => props.accessibilityRole === 'tabbar');

export const tabCountsPerTabBar = (): number[] =>
  tabBars().map((bar) => within(bar).getAllByRole('button').length);

export const shownTabs = (): ShownTab[] =>
  tabBars().flatMap((bar) =>
    within(bar)
      .getAllByRole('button')
      .map(({ props }) => {
        const tab = TabSchema.parse(props);
        return {
          label: tab.accessibilityLabel,
          role: tab.role,
          selected: tab.accessibilityState.selected,
        };
      }),
  );

export const tabBarCollapsable = (): (boolean | undefined)[] =>
  tabBars().map(({ props }) => z.boolean().optional().parse(props.collapsable));
