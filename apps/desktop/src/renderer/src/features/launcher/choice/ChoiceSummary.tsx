import { Button } from '@relay/ui';
import type { SummaryLine } from './choice-summary';

export interface ChoiceSummaryProps {
  readonly lines: readonly SummaryLine[];
  readonly disabled: boolean;
  readonly onChange: () => void;
}

export function ChoiceSummary({ lines, disabled, onChange }: ChoiceSummaryProps) {
  return (
    <section className="lch-sum" aria-label="Nové vlákno v T3 Code">
      <header>
        <h4>Nové vlákno v T3 Code</h4>
        <Button disabled={disabled} onClick={onChange}>
          Zmeniť
        </Button>
      </header>
      <dl>
        {lines.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd title={value}>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
