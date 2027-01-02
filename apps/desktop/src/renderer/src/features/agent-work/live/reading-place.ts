export interface ReadingPlace {
  readonly rowKey: string;
  readonly offset: number;
  readonly atEnd: boolean;
  readonly open: ReadonlySet<string>;
}
