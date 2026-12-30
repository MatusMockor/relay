export class CursorTrail {
  private readonly followed = new Set<string>();
  private cut = false;

  constructor(private readonly maxPages: number) {}

  get isCut(): boolean {
    return this.cut;
  }

  follow(cursor: string | null): string | null {
    if (cursor === null) {
      return null;
    }
    if (this.followed.has(cursor) || this.followed.size + 1 >= this.maxPages) {
      this.cut = true;
      return null;
    }
    this.followed.add(cursor);
    return cursor;
  }
}
