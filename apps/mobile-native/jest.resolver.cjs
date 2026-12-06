'use strict';

const reanimatedResolver = require('react-native-reanimated/jest/resolver');

const APP_ROOT = __dirname;
const SINGLETON = /^(react|react-native|@tanstack\/react-query|zustand)(\/|$)/;

module.exports = (request, options) =>
  reanimatedResolver(
    request,
    SINGLETON.test(request) ? { ...options, basedir: APP_ROOT } : options,
  );
