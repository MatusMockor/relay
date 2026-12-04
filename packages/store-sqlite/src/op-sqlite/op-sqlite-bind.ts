import type { ExpoSqliteBindParams, ExpoSqliteBindValue } from '../expo/expo-sqlite-like';
import type { OpSqliteScalar } from './op-sqlite-database-like';

const bindValue = (value: ExpoSqliteBindValue): OpSqliteScalar => {
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  return value;
};

export const bindParams = (params: ExpoSqliteBindParams): OpSqliteScalar[] => {
  if (!Array.isArray(params)) {
    throw new TypeError('Named SQLite parameters are not supported');
  }
  return params.map(bindValue);
};
