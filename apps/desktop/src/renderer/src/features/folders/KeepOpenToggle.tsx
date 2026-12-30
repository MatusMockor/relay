import { cx, Icon } from '@relay/ui';

interface KeepOpenToggleProps {
  readonly kept: boolean;
  readonly unfolded: boolean;
  readonly onToggle: () => void;
}

export function KeepOpenToggle({ kept, unfolded, onToggle }: KeepOpenToggleProps) {
  return (
    <button
      type="button"
      className={cx('src-keep', kept && 'kept', !unfolded && 'shut')}
      aria-pressed={kept}
      aria-label="Nechať rozbalené"
      title={kept ? 'Nenechávať rozbalené' : 'Nechať rozbalené'}
      onClick={onToggle}
    >
      <Icon name="down" size={11} />
    </button>
  );
}
