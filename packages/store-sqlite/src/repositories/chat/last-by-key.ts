export const lastByKey = <Item>(
  items: readonly Item[],
  keyOf: (item: Item) => string,
): readonly Item[] => [...new Map(items.map((item) => [keyOf(item), item])).values()];
