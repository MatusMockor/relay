export type SqliteConstraint = 'conflict' | 'foreign-key';

type ConstraintClassifier = (chain: readonly Error[]) => SqliteConstraint | null;

const BY_CODE: Readonly<Record<string, SqliteConstraint>> = {
  SQLITE_CONSTRAINT_UNIQUE: 'conflict',
  SQLITE_CONSTRAINT_PRIMARYKEY: 'conflict',
  SQLITE_CONSTRAINT_FOREIGNKEY: 'foreign-key',
};

const BY_EXTENDED_CODE: ReadonlyMap<number, SqliteConstraint> = new Map([
  [1555, 'conflict'],
  [2067, 'conflict'],
  [787, 'foreign-key'],
]);

const BY_MESSAGE: readonly (readonly [string, SqliteConstraint])[] = [
  ['UNIQUE constraint failed', 'conflict'],
  ['FOREIGN KEY constraint failed', 'foreign-key'],
];

const errorChain = (error: unknown): Error[] => {
  const chain: Error[] = [];
  for (let current = error; current instanceof Error; current = current.cause) {
    if (chain.includes(current)) {
      return chain;
    }
    chain.push(current);
  }
  return chain;
};

const codeOf = (error: Error): string | null =>
  'code' in error && typeof error.code === 'string' ? error.code : null;

const extendedCodeOf = (error: Error): number | null =>
  'errcode' in error && typeof error.errcode === 'number' ? error.errcode : null;

const byCode: ConstraintClassifier = (chain) => {
  const code = chain.map(codeOf).find((value) => value !== null) ?? null;
  return code === null ? null : (BY_CODE[code] ?? null);
};

const byExtendedCode: ConstraintClassifier = (chain) =>
  chain
    .map(extendedCodeOf)
    .map((code) => (code === null ? undefined : BY_EXTENDED_CODE.get(code)))
    .find((constraint) => constraint !== undefined) ?? null;

const byMessage: ConstraintClassifier = (chain) =>
  BY_MESSAGE.find(([text]) => chain.some((error) => error.message.includes(text)))?.[1] ?? null;

const CLASSIFIERS: readonly ConstraintClassifier[] = [byCode, byExtendedCode, byMessage];

export const sqliteConstraintOf = (error: unknown): SqliteConstraint | null => {
  const chain = errorChain(error);
  return CLASSIFIERS.reduce<SqliteConstraint | null>(
    (found, classify) => found ?? classify(chain),
    null,
  );
};
