export function CountBadge({ count }: { readonly count: number }) {
  return count > 0 ? <span className="n">{count}</span> : null;
}
