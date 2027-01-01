import type { HermesRow, HermesTranscript } from './hermes-work-schemas';
import { itemsOfRows, rowKeyOf, submissionsOf } from './row-items';
import type { WorkItem } from './work-items';

const MAX_ROWS = 300;
const KEPT_ROWS = 150;

const startOfKept = (rows: readonly HermesRow[]): number => {
  const from = rows.length - KEPT_ROWS;
  const message = rows.findIndex(({ role }, index) => index >= from && role !== 'tool');
  return message === -1 ? from : message;
};

export class TranscriptWindow {
  rows: readonly HermesRow[] = [];
  items: readonly WorkItem[] = [];
  cursor: string | null = null;
  private readonly inputs = new Set<string>();
  private isCut = false;

  get hasEarlier(): boolean {
    return this.isCut || this.cursor !== null;
  }

  holds(inputId: string): boolean {
    return this.inputs.has(inputId);
  }

  accept(page: HermesTranscript): void {
    page.rows.flatMap(submissionsOf).forEach((id) => this.inputs.add(id));
    this.extend(page);
    this.items = itemsOfRows(this.rows);
  }

  private extend(page: HermesTranscript): void {
    const [first] = page.rows;
    const start =
      first === undefined ? -1 : this.rows.findIndex((row) => rowKeyOf(row) === rowKeyOf(first));
    if (start <= 0) {
      this.rows = page.rows;
      this.cursor = page.next_cursor;
      this.isCut = false;
      return;
    }
    this.rows = [...this.rows.slice(0, start), ...page.rows];
    if (this.rows.length > MAX_ROWS) {
      this.rows = this.rows.slice(startOfKept(this.rows));
      this.cursor = null;
      this.isCut = true;
    }
  }
}
