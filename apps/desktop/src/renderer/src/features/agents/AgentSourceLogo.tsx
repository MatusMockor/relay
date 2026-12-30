import type { AgentSourceKind } from '@relay/shared';
import type { ReactNode } from 'react';

const SHAPE: Readonly<Record<AgentSourceKind, ReactNode>> = {
  t3: (
    <>
      <rect x="2" y="3" width="20" height="18" rx="5" fill="currentColor" stroke="none" />
      <path className="ag-logo-in" d="m6 8 4 4-4 4m6 0h5" strokeWidth="2.2" />
    </>
  ),
  hermes: <path d="M1 4h22l-5 5H6zm4 7h12l-4 4H9zm5 6h4l-2 5z" fill="currentColor" stroke="none" />,
  paperclip: (
    <path
      d="m19.8 11.6-8.6 8.6a5.85 5.85 0 0 1-8.3-8.3l9.1-9a4 4 0 0 1 5.7 5.6l-9 9a2.1 2.1 0 0 1-3-3L14 6.3"
      strokeWidth="2.35"
    />
  ),
};

export interface AgentSourceLogoProps {
  readonly source: AgentSourceKind;
  readonly size?: number;
}

export function AgentSourceLogo({ source, size = 17 }: AgentSourceLogoProps) {
  return (
    <svg
      className={`ag-logo ag-logo-${source}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {SHAPE[source]}
    </svg>
  );
}
