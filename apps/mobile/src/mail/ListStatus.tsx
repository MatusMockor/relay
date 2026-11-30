import { cx } from '@relay/ui';

export interface ListStatusProps {
  readonly text: string;
  readonly loading?: boolean;
  readonly onRetry?: () => void;
}

export function ListStatus({ text, loading = false, onRetry }: ListStatusProps) {
  return (
    <div className={cx('m-status', loading && 'loading')}>
      <p role="status">{text}</p>
      {onRetry === undefined ? null : (
        <button type="button" className="m-list-button" onClick={onRetry}>
          Skúsiť znova
        </button>
      )}
    </div>
  );
}
