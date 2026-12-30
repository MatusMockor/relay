import type { ReactNode } from 'react';

export interface SetupStepsProps {
  readonly label: string;
  readonly children: ReactNode;
}

export function SetupSteps({ label, children }: SetupStepsProps) {
  return (
    <ol className="cn-steps" aria-label={label}>
      {children}
    </ol>
  );
}
