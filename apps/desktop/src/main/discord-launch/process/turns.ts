export class Turns {
  private latest = 0;

  next(): number {
    this.latest += 1;
    return this.latest;
  }

  isLatest(turn: number): boolean {
    return turn === this.latest;
  }
}
