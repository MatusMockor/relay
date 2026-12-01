import { cx } from '@relay/ui';
import type { Ref } from 'react';

export interface ListStatusProps {
  readonly text: string;
  readonly loading?: boolean;
  readonly onRetry?: () => void;
  readonly ref?: Ref<HTMLParagraphElement>;
}

export function ListStatus({ text, loading = false, onRetry, ref }: ListStatusProps) {
  return (
    <div className={cx('m-status', loading && 'loading')}>
      <p ref={ref} role="status">
        {text}
      </p>
      {onRetry === undefined ? null : (
        <button type="button" className="m-list-button" onClick={onRetry}>
          Skúsiť znova
        </button>
      )}
    </div>
  );
}
