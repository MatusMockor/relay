export class Turns {
  private latest = 0;

  get current(): number {
    return this.latest;
  }

  next(): number {
    this.latest += 1;
    return this.latest;
  }

  isLatest(turn: number): boolean {
    return turn === this.latest;
  }
}
