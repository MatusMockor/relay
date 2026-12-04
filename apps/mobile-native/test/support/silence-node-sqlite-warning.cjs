'use strict';

const NODE_SQLITE_WARNING = /^SQLite is an experimental feature/;
const emitWarning = process.emitWarning.bind(process);

process.emitWarning = (warning, ...rest) => {
  const text = typeof warning === 'string' ? warning : String(warning?.message ?? '');
  if (NODE_SQLITE_WARNING.test(text)) {
    return;
  }
  emitWarning(warning, ...rest);
};
