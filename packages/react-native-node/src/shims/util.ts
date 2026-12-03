import './process-global';
import util from 'util/util.js';
import { isDeepStrictEqual } from './deep-strict-equal';

export const { format, inspect, inherits, promisify, callbackify, deprecate, debuglog, types } =
  util;

export { isDeepStrictEqual };

export default { ...util, isDeepStrictEqual };
