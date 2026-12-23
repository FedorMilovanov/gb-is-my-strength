import { chromium, webkit } from '/tmp/gb-reader-8c68656/node_modules/playwright/index.mjs';
const chromeLaunch = chromium.launch.bind(chromium);
chromium.launch = (options = {}) => chromeLaunch({
  ...options,
  executablePath: process.env.ARENA_CHROMIUM_EXECUTABLE,
  args: [...(options.args || []), '--no-sandbox', '--disable-dev-shm-usage'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.ARENA_CHROMIUM_LD_LIBRARY_PATH || process.env.LD_LIBRARY_PATH || '' },
});
const webkitLaunch = webkit.launch.bind(webkit);
webkit.launch = (options = {}) => webkitLaunch({
  ...options,
  executablePath: process.env.ARENA_WEBKIT_LAUNCHER,
  env: {
    ...process.env,
    NODE_PATH: '/tmp/arena-webkit-gb-clean/node/node_modules',
    PLAYWRIGHT_BROWSERS_PATH: '/tmp/arena-webkit-gb-clean/browsers',
    ARENA_WEBKIT_LIBS_ROOT: '/tmp/arena-webkit-gb-clean/libs',
    ARENA_WEBKIT_BROWSER_DIR: '/tmp/arena-webkit-gb-clean/browsers/webkit-2388',
    ARENA_WEBKIT_STATE_DIR: '/tmp/arena-webkit-gb-clean/.cache',
  },
});
