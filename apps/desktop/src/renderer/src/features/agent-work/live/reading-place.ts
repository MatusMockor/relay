export interface ReadingPlace {
  readonly rowKey: string;
  readonly offset: number;
  readonly atEnd: boolean;
  readonly height: number;
  readonly open: ReadonlySet<string>;
}
