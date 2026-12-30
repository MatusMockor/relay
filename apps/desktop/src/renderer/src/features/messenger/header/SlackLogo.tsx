const PETALS = ['#36c5f0', '#2eb67d', '#ecb22e', '#e01e5a'];

export function SlackLogo({ size = 16 }: { readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {PETALS.map((color, index) => (
        <g key={color} fill={color} transform={`rotate(${String(index * 90)} 12 12)`}>
          <rect x="1" y="6.5" width="10.25" height="4.75" rx="2.375" />
          <path d="M11.25 5.4H8.9a2.35 2.35 0 1 1 2.35-2.35Z" />
        </g>
      ))}
    </svg>
  );
}
