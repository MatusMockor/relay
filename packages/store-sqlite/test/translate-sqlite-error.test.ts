import { DatabaseSync } from 'node:sqlite';
import { ConflictError, NotFoundError, ValidationError } from '@relay/engine';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { translateSqliteError } from '../src/executor/translate-sqlite-error';

const SCHEMA = `
  create table parents (
    id text primary key,
    email text not null unique,
    rank integer not null default 0 check (rank >= 0)
  );
  create table children (id text primary key, parent_id text not null references parents(id));
  insert into parents (id, email) values ('p-1', 'a@relay.test');
`;

const DUPLICATE_KEY = "insert into parents (id, email) values ('p-1', 'b@relay.test')";
const DUPLICATE_UNIQUE = "insert into parents (id, email) values ('p-2', 'a@relay.test')";
const MISSING_PARENT = "insert into children values ('c-1', 'missing')";
const FAILED_CHECK = "insert into parents values ('p-3', 'c@relay.test', -1)";

const errorOf = (run: () => unknown): unknown => {
  try {
    run();
    return null;
  } catch (error) {
    return error;
  }
};

const betterSqliteError = (statement: string): unknown => {
  const database = new Database(':memory:');
  database.pragma('foreign_keys = ON');
  database.exec(SCHEMA);
  const error = errorOf(() => database.prepare(statement).run());
  database.close();
  return error;
};

const nodeSqliteError = (statement: string): unknown => {
  const database = new DatabaseSync(':memory:');
  database.exec('pragma foreign_keys = on');
  database.exec(SCHEMA);
  const error = errorOf(() => database.prepare(statement).run());
  database.close();
  return error;
};

const DRIVERS = [
  ['better-sqlite3', betterSqliteError],
  ['node:sqlite', nodeSqliteError],
] as const;

const expoError = (detail: string): Error =>
  new Error(
    `Call to function 'NativeStatement.runSync' has been rejected.\n→ Caused by: Error code 19: ${detail}`,
  );

describe('translateSqliteError', () => {
  describe.each(DRIVERS)('with %s errors', (_driver, failWith) => {
    it('maps a duplicate primary key to a ConflictError', () => {
      expect(translateSqliteError(failWith(DUPLICATE_KEY))).toBeInstanceOf(ConflictError);
    });

    it('maps a duplicate unique value to a ConflictError', () => {
      expect(translateSqliteError(failWith(DUPLICATE_UNIQUE))).toBeInstanceOf(ConflictError);
    });

    it('maps a missing foreign key to a ValidationError', () => {
      expect(translateSqliteError(failWith(MISSING_PARENT))).toBeInstanceOf(ValidationError);
    });

    it('returns other constraint failures unchanged', () => {
      const original = failWith(FAILED_CHECK);

      expect(original).toBeInstanceOf(Error);
      expect(translateSqliteError(original)).toBe(original);
    });

    it('keeps the original error as the cause', () => {
      const original = failWith(DUPLICATE_KEY);

      expect(translateSqliteError(original)).toMatchObject({ cause: original });
    });
  });

  it('maps errors that carry only the SQLite message text', () => {
    expect(
      translateSqliteError(expoError('UNIQUE constraint failed: parents.email')),
    ).toBeInstanceOf(ConflictError);
    expect(translateSqliteError(expoError('FOREIGN KEY constraint failed'))).toBeInstanceOf(
      ValidationError,
    );
  });

  it('finds a constraint failure in the cause chain', () => {
    const wrapped = new Error('Failed query', { cause: nodeSqliteError(MISSING_PARENT) });
    const message = new Error('outer', {
      cause: expoError('UNIQUE constraint failed: parents.id'),
    });

    expect(translateSqliteError(wrapped)).toBeInstanceOf(ValidationError);
    expect(translateSqliteError(message)).toBeInstanceOf(ConflictError);
  });

  it('leaves engine errors untouched even when a SQLite constraint failure caused them', () => {
    const taken = new ConflictError('Štítok s týmto názvom už existuje', {
      cause: new ConflictError('The record conflicts with an existing record', {
        cause: nodeSqliteError(DUPLICATE_UNIQUE),
      }),
    });
    const missing = new NotFoundError('Label', 'UNIQUE constraint failed');

    expect(translateSqliteError(taken)).toBe(taken);
    expect(translateSqliteError(missing)).toBe(missing);
  });

  it('returns other errors unchanged', () => {
    const check = expoError('CHECK constraint failed: parents');
    const plain = new Error('boom');

    expect(translateSqliteError(check)).toBe(check);
    expect(translateSqliteError(plain)).toBe(plain);
    expect(translateSqliteError('text')).toBe('text');
  });
});
