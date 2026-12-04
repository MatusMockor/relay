'use strict';

const APP_ROOT = __dirname;
const SINGLETON = /^(react|react-native|@tanstack\/react-query)(\/|$)/;

module.exports = (request, options) =>
  options.defaultResolver(
    request,
    SINGLETON.test(request) ? { ...options, basedir: APP_ROOT } : options,
  );
