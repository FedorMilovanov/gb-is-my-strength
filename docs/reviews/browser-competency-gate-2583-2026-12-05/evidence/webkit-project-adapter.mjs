import { webkit } from '/tmp/gb-reader-8c68656/node_modules/playwright/index.mjs';
const launch=webkit.launch.bind(webkit);
webkit.launch=(options={})=>launch({...options,executablePath:'/tmp/arena-webkit-gb-clean/launcher.sh',env:{...process.env,NODE_PATH:'/tmp/arena-webkit-gb-clean/node/node_modules',PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-gb-clean/browsers',ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-gb-clean/libs',ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-gb-clean/browsers/webkit-2388',ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-gb-clean/.cache'}});
