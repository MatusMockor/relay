import type { HermesRow, HermesTranscript } from './hermes-work-schemas';
import { rowKeyOf } from './row-items';

export class TranscriptWindow {
  rows: readonly HermesRow[] = [];
  cursor: string | null = null;

  accept(page: HermesTranscript): void {
    const [first] = page.rows;
    const start =
      first === undefined ? -1 : this.rows.findIndex((row) => rowKeyOf(row) === rowKeyOf(first));
    if (start === -1) {
      this.rows = page.rows;
      this.cursor = page.next_cursor;
      return;
    }
    this.rows = [...this.rows.slice(0, start), ...page.rows];
    this.cursor = start === 0 ? page.next_cursor : this.cursor;
  }
}
