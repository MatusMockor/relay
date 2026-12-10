export interface SubjectFieldProps {
  readonly value: string;
  readonly readOnly: boolean;
  readonly onChange: (subject: string) => void;
}

export function SubjectField({ value, readOnly, onChange }: SubjectFieldProps) {
  return (
    <div className="nm-f">
      <span className="lb">Predmet</span>
      <input
        id="nm-subj"
        placeholder="O čom píšeš"
        autoComplete="off"
        aria-label="Predmet"
        readOnly={readOnly}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </div>
  );
}
