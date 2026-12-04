import browserProcess from 'process/browser.js';
import { runGuarded } from './callback-errors';

const nextTick = (callback: (...args: unknown[]) => void, ...args: unknown[]): void => {
  void Promise.resolve().then(() => {
    runGuarded(callback, args);
  });
};

const emitWarning = (): void => undefined;

browserProcess.nextTick = nextTick;
browserProcess.env = {};
browserProcess.platform = 'ios';
browserProcess.version = 'v22.0.0';
browserProcess.versions = { node: '22.0.0' };
browserProcess.emitWarning = emitWarning;

const { env, platform, version, versions, argv, browser, cwd } = browserProcess;

export { argv, browser, cwd, emitWarning, env, nextTick, platform, version, versions };

export default browserProcess;
