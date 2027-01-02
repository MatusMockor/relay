export interface SearchProblem {
  readonly text: string;
  readonly retry: (() => void) | null;
}

export function ProblemNote({ text, retry }: SearchProblem) {
  return (
    <div className="spal-note" role="status">
      {text}
      {retry === null ? null : (
        <button
          type="button"
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          onClick={retry}
        >
          Skúsiť znova
        </button>
      )}
    </div>
  );
}
