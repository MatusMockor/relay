import { Button, Icon } from '@relay/ui';
import { POSTPONED } from './postpone-words';
import { togglePostponedList, usePostponedStore } from './postponed-store';

export function PostponedToggle({ count }: { readonly count: number }) {
  const listed = usePostponedStore((state) => state.listed);
  return (
    <Button
      variant="ghost"
      className="run-postponed"
      aria-expanded={listed}
      onClick={togglePostponedList}
    >
      <Icon name="down" size={13} />
      {`${POSTPONED} (${String(count)})`}
    </Button>
  );
}
