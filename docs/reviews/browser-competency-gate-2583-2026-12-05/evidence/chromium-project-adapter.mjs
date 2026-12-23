import { chromium } from '/tmp/gb-reader-8c68656/node_modules/playwright/index.mjs';
const launch=chromium.launch.bind(chromium);
chromium.launch=(options={})=>launch({...options,executablePath:process.env.ARENA_CHROMIUM_EXECUTABLE,args:[...(options.args||[]),'--no-sandbox','--disable-dev-shm-usage'],env:{...process.env,LD_LIBRARY_PATH:process.env.ARENA_CHROMIUM_LD_LIBRARY_PATH}});
