import { NextPreview } from '../next/NextPreview';
import { CalendarBody } from './CalendarPane';

export function NextPane() {
  return (
    <div className="nx-side">
      <div className="nx-side-item">
        <NextPreview />
      </div>
      <section className="nx-side-day" aria-label="Kalendár">
        <CalendarBody />
      </section>
    </div>
  );
}
