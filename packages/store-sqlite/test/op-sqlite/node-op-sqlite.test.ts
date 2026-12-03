import { describe, expect, it } from 'vitest';
import { nodeOpSqlite } from '../support/node-op-sqlite';

describe('nodeOpSqlite', () => {
  it('runs every statement of a script like op-sqlite', () => {
    const db = nodeOpSqlite(':memory:');

    db.executeSync(
      'create table first (id integer); create table second (id integer); insert into second values (1)',
    );
    const { rows } = db.executeSync('select count(*) as count from second');
    db.close();

    expect(rows).toEqual([{ count: 1 }]);
  });

  it('omits the insert id when no row changed', () => {
    const db = nodeOpSqlite(':memory:');
    db.executeSync('create table probes (id integer primary key, flag integer)');

    const untouched = db.executeSync('update probes set flag = ? where id = ?', [1, 7]);
    const inserted = db.executeSync('insert into probes (flag) values (?)', [1]);
    db.close();

    expect(untouched).toStrictEqual({ rowsAffected: 0, rows: [] });
    expect(inserted).toStrictEqual({ rowsAffected: 1, insertId: 1, rows: [] });
  });
});
