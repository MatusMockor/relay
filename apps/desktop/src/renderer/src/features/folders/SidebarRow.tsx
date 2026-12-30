import { cx } from '@relay/ui';
import type { MouseEvent, ReactNode } from 'react';

export interface SidebarRowProps {
  readonly icon: ReactNode;
  readonly label: string;
  readonly title?: string;
  readonly on?: boolean;
  readonly within?: boolean;
  readonly sub?: boolean;
  readonly unread?: boolean;
  readonly expanded?: boolean;
  readonly tail?: ReactNode;
  readonly onOpen: () => void;
  readonly onMenu?: (event: MouseEvent) => void;
}

export function SidebarRow({
  icon,
  label,
  title,
  on = false,
  within = false,
  sub = false,
  unread = false,
  expanded,
  tail = null,
  onOpen,
  onMenu,
}: SidebarRowProps) {
  return (
    <button
      type="button"
      className={cx(
        'f src-f',
        sub && 'src-sub',
        on && 'on',
        within && 'within',
        unread && 'unread',
      )}
      title={title ?? label}
      aria-current={on ? 'page' : undefined}
      aria-expanded={expanded}
      onClick={onOpen}
      onContextMenu={onMenu}
    >
      {icon}
      <span className="fl">{label}</span>
      {tail}
    </button>
  );
}
