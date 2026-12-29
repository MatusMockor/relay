export function TaskFailure({ failure }: { readonly failure: string | null }) {
  if (failure === null) {
    return null;
  }
  return (
    <p className="ts-err" role="alert">
      {failure}
    </p>
  );
}
