import type { SourceKey } from '@relay/shared';
import type { ReactNode } from 'react';

const SLACK_COLORS = ['#36c5f0', '#2eb67d', '#ecb22e', '#e01e5a'] as const;

const SHAPES: Readonly<Record<SourceKey, ReactNode>> = {
  slack: SLACK_COLORS.map((color, index) => (
    <g key={color} fill={color} transform={`rotate(${String(90 * index)} 12 12)`}>
      <rect x="1" y="6.5" width="10.25" height="4.75" rx="2.375" />
      <path d="M11.25 5.4H8.9a2.35 2.35 0 1 1 2.35-2.35Z" />
    </g>
  )),
  discord: (
    <path
      fill="currentColor"
      fillRule="evenodd"
      d="M5 4.7Q7 3.8 9 3.5L9.8 5a14 14 0 0 1 4.4 0l.8-1.5q2 .3 4 1.2 3.5 5.1 3.7 12.5-2.3 2-5.8 3.1l-1.4-2.1 2.2-1.1-.6-.5q-5 2.2-10.2 0l-.6.5 2.2 1.1-1.4 2.1q-3.5-1.1-5.8-3.1Q1.5 9.8 5 4.7ZM8.5 10.1c-1 0-1.85 1-1.85 2.2s.85 2.2 1.85 2.2 1.85-1 1.85-2.2-.85-2.2-1.85-2.2Zm7 0c-1 0-1.85 1-1.85 2.2s.85 2.2 1.85 2.2 1.85-1 1.85-2.2-.85-2.2-1.85-2.2Z"
    />
  ),
  t3: (
    <>
      <rect x="2" y="3" width="20" height="18" rx="5" fill="currentColor" />
      <path className="src-logo-cut" d="m6 8 4 4-4 4m6 0h5" strokeWidth="2.2" />
    </>
  ),
  hermes: <path fill="currentColor" d="M1 4h22l-5 5H6zm4 7h12l-4 4H9zm5 6h4l-2 5z" />,
  paperclip: (
    <path
      stroke="currentColor"
      strokeWidth="2.35"
      d="m19.8 11.6-8.6 8.6a5.85 5.85 0 0 1-8.3-8.3l9.1-9a4 4 0 0 1 5.7 5.6l-9 9a2.1 2.1 0 0 1-3-3L14 6.3"
    />
  ),
  mail: (
    <g stroke="currentColor" strokeWidth="1.7">
      <rect x="2" y="4.5" width="20" height="15" rx="3" />
      <path d="m3.3 6 8.7 7 8.7-7" />
    </g>
  ),
};

export interface SourceLogoProps {
  readonly source: SourceKey;
  readonly size?: number;
}

export function SourceLogo({ source, size = 18 }: SourceLogoProps) {
  return (
    <svg
      className={`src-logo src-logo-${source}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {SHAPES[source]}
    </svg>
  );
}
