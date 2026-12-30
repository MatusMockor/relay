import type { ReactNode } from 'react';

export interface Command {
  readonly id: string;
  readonly label: string;
  readonly sub?: string;
  readonly keys: readonly string[];
  readonly icon: ReactNode;
  readonly alias: string;
  readonly group?: 'sources';
  readonly typedOnly?: boolean;
  readonly run: () => void;
}
