export function SkeletonRow({ width }: { readonly width: string }) {
  return (
    <div className="spal-row spal-skel" aria-hidden="true">
      <span className="sk" style={{ width: 80 }} />
      <span className="sk" style={{ width }} />
      <span className="sk" style={{ width: 34 }} />
    </div>
  );
}
